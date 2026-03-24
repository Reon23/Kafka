# main.py - FIXED STATE DIMENSION HANDLING

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import os
from datetime import datetime
from stable_baselines3 import PPO
from pymongo import MongoClient

from model import PredictReq, PredictResp
from Reinforcement_model.neuro_env import ACTION_NAMES
from helpers import log_user_interaction, reset_user_history
from MultiArmedBandit.bandit_model import ContextualBanditManager

# -----------------------------
# Configuration
# -----------------------------
STATE_DIM = 13  # Standardized state dimension
CATEGORY_DIM = 3  # Category one-hot encoding
BANDIT_STATE_DIM = STATE_DIM + CATEGORY_DIM  # 16D for bandit

app = FastAPI(title="🧠 NeuroAdapt AI Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB Setup
MONGO_URI = os.environ.get(
    "MONGO_URI",
    "mongodb+srv://prajwal:prajwal@cluster0.2w26uyc.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0",
)
client = MongoClient(MONGO_URI)
db = client["neuroadapt"]
predictions_col = db["predictions"]
feedback_col = db["feedback"]

# Load RL Model
MODEL_PATH = os.environ.get(
    "RL_MODEL_PATH", "Reinforcement_model/models/ppo_neuro_final.zip"
)
try:
    rl_model = PPO.load(MODEL_PATH)
    print(f"✅ Loaded global RL model from {MODEL_PATH}")
except Exception as e:
    rl_model = None
    print(f"⚠️ Global RL model not loaded: {e}")

user_rl_models = {}

# Initialize Bandit
bandit_manager = ContextualBanditManager(n_features=BANDIT_STATE_DIM, alpha=3.0)

# -----------------------------
# State Processing Utilities
# -----------------------------
def normalize_state(state_list, target_dim=STATE_DIM):
    """
    Normalize state to target dimension (default 13D)
    
    Args:
        state_list: Input state of variable length
        target_dim: Target dimension (13 for core metrics)
    
    Returns:
        numpy array of shape (target_dim,)
    """
    try:
        arr = np.array(state_list, dtype=np.float32)
    except Exception:
        arr = np.array([0.5] * target_dim, dtype=np.float32)
    
    if len(arr) > target_dim:
        # Truncate if too long
        return arr[:target_dim]
    elif len(arr) < target_dim:
        # Pad with neutral value (0.5) if too short
        padding = np.full(target_dim - len(arr), 0.5, dtype=np.float32)
        return np.concatenate([arr, padding])
    
    return arr


def add_category_encoding(state_13d, category="strong"):
    """
    Add category one-hot encoding to 13D state → 16D for bandit
    
    Categories:
        - strong: [1, 0, 0] - High confidence users
        - medium: [0, 1, 0] - Average users
        - weak: [0, 0, 1] - New/struggling users
    """
    category_map = {
        "strong": [1, 0, 0],
        "medium": [0, 1, 0],
        "weak": [0, 0, 1]
    }
    
    encoding = category_map.get(category, [1, 0, 0])
    return np.concatenate([state_13d, np.array(encoding, dtype=np.float32)])

def infer_user_category_from_state(state_13d: np.ndarray) -> str:
    """Infer category from normalized 13D state vector"""
    if state_13d is None or len(state_13d) < 13:
        return "medium"
    
    try:
        if not isinstance(state_13d, np.ndarray):
            state_13d = np.array(state_13d, dtype=np.float32)
        
        cognitive_load = (
            float(state_13d[0]) * 0.3 +   # abandonment
            float(state_13d[3]) * 0.3 +   # task switching
            float(state_13d[4]) * 0.2 +   # errors
            float(state_13d[11]) * 0.2    # frustration
        )
        
        if cognitive_load < 0.3:
            return "strong"
        elif cognitive_load < 0.6:
            return "medium"
        else:
            return "weak"
    except (IndexError, TypeError, ValueError) as e:
        print(f"⚠️ Error in infer_user_category_from_state: {e}")
        return "medium"


def infer_user_category_from_metrics(metrics: dict) -> str:
    """Infer category from raw metrics dictionary (legacy)"""
    if not metrics:
        return "medium"
    
    try:
        abandonment = metrics.get("abandonment_rate", 0.5)
        task_switch = metrics.get("task_switch_rate", 0.5)
        error_rate = metrics.get("error_rate", 0.5)
        
        cognitive_load = (
            abandonment * 0.4 + 
            task_switch * 0.3 + 
            error_rate * 0.3
        )
        
        if cognitive_load < 0.3:
            return "strong"
        elif cognitive_load < 0.6:
            return "medium"
        else:
            return "weak"
    except (KeyError, TypeError, ValueError) as e:
        print(f"⚠️ Error in infer_user_category_from_metrics: {e}")
        return "medium"
# -----------------------------
# Reward Function
# -----------------------------
def compute_reward(metrics: dict | None):
    """
    Compute reward from interaction metrics
    
    Reward components:
    - Negative: abandonment, hesitation, dwell time, task switching
    - Positive: completion, low cognitive load
    """
    if not metrics:
        return 0.0
    
    reward = 0.0
    
    # Penalize negative behaviors
    reward -= metrics.get("abandonment_rate", 0) * 10  # Heavy penalty
    reward -= metrics.get("hesitation_time", 0) * 2
    reward -= metrics.get("dwell_time", 0) * 2
    reward += (1 - metrics.get("task_switch_rate", 0)) * 2
    
    # Bonus for successful completion
    if metrics.get("task_completed", False):
        reward += 5
    
    return float(np.clip(reward, -15, 15))


# -----------------------------
# Model Management
# -----------------------------
def load_user_model(user_id: str):
    """Load user-specific RL model if available"""
    if user_id in user_rl_models:
        return user_rl_models[user_id]
    
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    if os.path.exists(user_model_path):
        try:
            model = PPO.load(user_model_path)
            user_rl_models[user_id] = model
            print(f"✅ Loaded personalized RL model for user {user_id}")
            return model
        except Exception as e:
            print(f"❌ Failed to load user model for {user_id}: {e}")
            return None
    return None


# -----------------------------
# API Endpoints
# -----------------------------
@app.get("/")
def root():
    return {
        "message": "✅ NeuroAdapt backend running",
        "version": "2.0",
        "features": ["rl", "bandit", "mcp", "personalization"]
    }



# Add this to your main.py

@app.post("/init_user_state", response_model=PredictResp)
async def init_user_state(req: PredictReq):
    """Initialize user state from survey"""
    user_id = req.user_id
    state_13d = normalize_state(req.state, STATE_DIM)
    user_category = infer_user_category_from_state(state_13d)
    
    print(f"\n🎯 Initializing user {user_id}")
    
    # Calculate cognitive load
    cognitive_load = (
        float(state_13d[0]) * 0.3 +
        float(state_13d[3]) * 0.3 +
        float(state_13d[4]) * 0.2 +
        float(state_13d[11]) * 0.2
    )
    
    # Choose first action based on category
    if user_category == "weak":
        action_idx = 4  # Balance
    elif user_category == "strong":
        action_idx = 0  # SendMoney
    else:
        action_idx = 1  # ReceiveMoney
    
    action_name = ACTION_NAMES[action_idx]
    
    # ✅ LOG initialization (no reward)
    try:
        log_user_interaction(
            user_id=user_id,
            state=state_13d.tolist(),
            action=action_idx,
            action_name=action_name,
            metrics=req.metrics or {},
            reward=None  # ✅ No reward for initialization
        )
    except Exception as e:
        print(f"   ⚠️ Logging error: {e}")
    
    return PredictResp(
        model_used="initialization",
        action=action_idx,
        action_name=action_name,
        reward=None,
        confidence=1.0,
        info={
            "user_category": user_category,
            "cognitive_load": float(cognitive_load),
            "ui_recommendations": {
                "show_descriptions": cognitive_load > 0.5,
                "simplified_layout": cognitive_load > 0.6,
            }
        }
    )


# Also update the /predict endpoint to better handle initial state
# Modify the existing /predict endpoint by adding this at the beginning:

@app.post("/predict", response_model=PredictResp)
def predict(req: PredictReq, background_tasks: BackgroundTasks):
    """Main prediction endpoint"""
    try:
        user_id = req.user_id
        
        # Normalize state
        state_13d = normalize_state(req.state, STATE_DIM)
        user_category = infer_user_category_from_state(state_13d)
        state_16d = add_category_encoding(state_13d, user_category)
        
        print(f"\n📥 /predict - User: {user_id}")
        
        # ===== CASE 1: Recording action =====
        if req.manual_action:
            print(f"   ✅ Recording: {req.manual_action}")
            
            try:
                action_idx = ACTION_NAMES.index(req.manual_action)
            except ValueError:
                action_idx = 0
            
            reward = 1.0 if (req.metrics and req.metrics.get("task_completed")) else 0.5
            
            try:
                if hasattr(bandit_manager, 'update'):
                    bandit_manager.update(user_id, state_16d, action_idx, reward)
            except Exception as e:
                print(f"   ⚠️ Bandit error: {e}")
            
            # ✅ LOG with all parameters
            background_tasks.add_task(
                log_user_interaction,
                user_id=user_id,
                state=state_13d.tolist(),
                action=action_idx,
                action_name=req.manual_action,
                metrics=req.metrics or {},
                reward=reward
            )
            
            return PredictResp(
                model_used="bandit_update",
                action=action_idx,
                action_name=req.manual_action,
                reward=reward,
                confidence=1.0,
                info={"user_category": user_category}
            )
        
        # ===== CASE 2: Prediction =====
        else:
            print(f"   🔮 Predicting")
            
            action_idx = 0
            try:
                if hasattr(bandit_manager, 'select_action'):
                    result = bandit_manager.select_action(state_16d)  # ✅ Correct
                    action_idx = result[0] if isinstance(result, tuple) else result
            except Exception as e:
                print(f"   ⚠️ Error: {e}")
            
            if action_idx is None or action_idx < 0 or action_idx >= len(ACTION_NAMES):
                action_idx = 0
            
            action_name = ACTION_NAMES[action_idx]
            
            # ✅ LOG with reward=None (prediction)
            background_tasks.add_task(
                log_user_interaction,
                user_id=user_id,
                state=state_13d.tolist(),
                action=action_idx,
                action_name=action_name,
                metrics=req.metrics or {},
                reward=None  # ✅ Explicitly None for predictions
            )
            
            return PredictResp(
                model_used="contextual_bandit",
                action=action_idx,
                action_name=action_name,
                reward=None,
                confidence=0.8,
                info={"user_category": user_category}
            )
    
    except Exception as e:
        print(f"\n❌ ERROR: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        
        return PredictResp(
            model_used="error_fallback",
            action=0,
            action_name="SendMoney",
            reward=None,
            confidence=0.0,
            info={"error": str(e)}
        )


# Helper function to analyze training data (for preview_training endpoint)
def analyze_training_data(feedback_data):
    """Analyze quality and distribution of training data"""
    if not feedback_data:
        return {"error": "No data"}
    
    # Count valid states
    valid_states = [f for f in feedback_data if len(f.get("state", [])) == 13]
    
    # Action distribution
    action_counts = {}
    for f in feedback_data:
        action = f.get("action_name", "unknown")
        action_counts[action] = action_counts.get(action, 0) + 1
    
    # Reward statistics
    rewards = [f.get("reward", 0) for f in feedback_data if f.get("reward") is not None]
    
    # Category distribution
    categories = {}
    for f in feedback_data:
        cat = f.get("user_category", "unknown")
        categories[cat] = categories.get(cat, 0) + 1
    
    return {
        "total_samples": len(feedback_data),
        "valid_13d_states": len(valid_states),
        "data_quality": len(valid_states) / len(feedback_data) if feedback_data else 0,
        "action_distribution": action_counts,
        "reward_stats": {
            "count": len(rewards),
            "mean": float(np.mean(rewards)) if rewards else None,
            "std": float(np.std(rewards)) if rewards else None,
            "min": float(np.min(rewards)) if rewards else None,
            "max": float(np.max(rewards)) if rewards else None
        },
        "category_distribution": categories,
        "time_span": {
            "first": feedback_data[0].get("timestamp").isoformat() if feedback_data else None,
            "last": feedback_data[-1].get("timestamp").isoformat() if feedback_data else None
        }
    }


def print_training_matrix(feedback_data, user_id):
    """Print detailed training data matrix to terminal"""
    print(f"\n📊 TRAINING DATA MATRIX - User {user_id}")
    print("="*120)
    print(f"{'#':<5} {'Timestamp':<20} {'Action':<20} {'Reward':<10} {'Category':<10} {'Cognitive Load':<15}")
    print("-"*120)
    
    for i, item in enumerate(feedback_data[:20]):  # Show first 20
        timestamp = item.get("timestamp", datetime.utcnow()).strftime("%Y-%m-%d %H:%M:%S")
        action = item.get("action_name", "unknown")[:18]
        reward = item.get("reward", 0)
        category = item.get("user_category", "unknown")
        
        # Calculate cognitive load from state if available
        state = item.get("state", [])
        if len(state) >= 13:
            cog_load = state[0] * 0.3 + state[3] * 0.3 + state[4] * 0.2 + state[11] * 0.2
        else:
            cog_load = 0.5
        
        print(f"{i+1:<5} {timestamp:<20} {action:<20} {reward:<10.3f} {category:<10} {cog_load:<15.4f}")
    
    if len(feedback_data) > 20:
        print(f"... and {len(feedback_data) - 20} more samples")
    
    print("="*120 + "\n")


def train_user_rl_wrapper(user_id: str, interaction_count: int):
    """
    Wrapper for train_user_rl to run in background
    Handles errors and logging
    """
    try:
        print(f"\n{'='*80}")
        print(f"🎓 BACKGROUND TRAINING STARTED")
        print(f"{'='*80}")
        print(f"User ID: {user_id}")
        print(f"Interactions: {interaction_count}")
        print(f"Started at: {datetime.utcnow().isoformat()}")
        
        # Call your existing train_user_rl function
        result = train_user_rl(user_id, total_timesteps=5000)
        
        if result:
            print(f"\n✅ TRAINING COMPLETED SUCCESSFULLY")
            print(f"   User: {user_id}")
            print(f"   Model: {result.get('path', 'N/A')}")
            print(f"   Samples: {result.get('feedback_samples', 'N/A')}")
            print(f"   Timesteps: {result.get('timesteps', 'N/A')}")
            
            # Store training metadata
            predictions_col.insert_one({
                "user_id": user_id,
                "event_type": "model_trained",
                "timestamp": datetime.utcnow(),
                "interaction_count": interaction_count,
                "training_result": result
            })
        else:
            print(f"⚠️ Training returned None for user {user_id}")
        
        print(f"{'='*80}\n")
        
    except Exception as e:
        print(f"\n❌ TRAINING FAILED")
        print(f"   User: {user_id}")
        print(f"   Error: {str(e)}")
        import traceback
        traceback.print_exc()
        print(f"{'='*80}\n")


@app.post("/predict", response_model=PredictResp)
def predict(req: PredictReq, background_tasks: BackgroundTasks):
    """
    Main prediction endpoint with:
    - Auto mode selection (Bandit → RL)
    - Comprehensive analytics
    - Auto-training triggers
    """
    try:
        user_id = req.user_id
        
        # ✅ AUTO-SELECT MODE based on user progress
        user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
        has_personalized_model = os.path.exists(user_model_path)
        feedback_count = feedback_col.count_documents({"user_id": user_id})
        
        # Automatically choose best mode for user
        if has_personalized_model and feedback_count >= 50:
            mode = "rl"
            model_description = "Personalized RL (Deep Learning)"
        else:
            mode = "bandit"
            model_description = "Contextual Bandit (Learning Phase)"
        
        # Normalize state to 13D
        state_13d = normalize_state(req.state, STATE_DIM)
        user_category = infer_user_category_from_state(state_13d)
        
        # Calculate cognitive load
        cognitive_load = (
            float(state_13d[0]) * 0.3 +
            float(state_13d[3]) * 0.3 +
            float(state_13d[4]) * 0.2 +
            float(state_13d[11]) * 0.2
        )
        
        # Detailed state analysis
        state_analysis = {
            "abandonment_rate": float(state_13d[0]),
            "hesitation_time": float(state_13d[1]),
            "dwell_time": float(state_13d[2]),
            "task_switch_rate": float(state_13d[3]),
            "error_rate": float(state_13d[4]),
            "completion_time": float(state_13d[5]),
            "navigation_depth": float(state_13d[6]),
            "backtrack_count": float(state_13d[7]),
            "help_requests": float(state_13d[8]),
            "session_duration": float(state_13d[9]),
            "focus_score": float(state_13d[10]),
            "frustration_indicator": float(state_13d[11]),
            "engagement_level": float(state_13d[12]),
        }
        
        print(f"\n📥 /predict - User: {user_id}")
        print(f"   Mode: {mode.upper()} ({model_description})")
        print(f"   Interactions: {feedback_count}")
        print(f"   Category: {user_category}, Cognitive Load: {cognitive_load:.4f}")
        
        # Create 16D state for bandit
        state_16d = add_category_encoding(state_13d, user_category)
        
        # ===== CASE 1: Recording action feedback =====
        if req.manual_action:
            print(f"   ✅ Recording: {req.manual_action}")
            
            # Get action index
            try:
                action_idx = ACTION_NAMES.index(req.manual_action)
            except ValueError:
                action_idx = 0
            
            # Calculate reward
            task_completed = req.metrics.get("task_completed", False) if req.metrics else False
            reward = 1.0 if task_completed else 0.5
            
            print(f"   Task Completed: {task_completed}")
            print(f"   Reward: {reward}")
            
            # Update bandit model
            try:
                if hasattr(bandit_manager, 'update'):
                    bandit_manager.update(user_id, state_16d, action_idx, reward)
                    print(f"   ✅ Bandit model updated")
            except Exception as e:
                print(f"   ⚠️ Bandit update error: {e}")
            
            # Calculate reward improvement
            baseline_reward = bandit_manager.user_baselines.get(user_id, {}).get("avg_reward", 0.5)
            reward_delta = reward - baseline_reward
            
            # Update baseline
            if user_id in bandit_manager.user_baselines:
                bandit_manager.user_baselines[user_id]["avg_reward"] = baseline_reward * 0.9 + reward * 0.1
                bandit_manager.user_baselines[user_id]["total_actions"] = (
                    bandit_manager.user_baselines[user_id].get("total_actions", 0) + 1
                )
            
            # Log interaction
            background_tasks.add_task(
                log_user_interaction,
                user_id=user_id,
                state=state_13d.tolist(),
                action=action_idx,
                action_name=req.manual_action,
                metrics=req.metrics or {},
                reward=reward
            )
            
            # 🎓 AUTO-TRAINING LOGIC
            should_train = False
            training_reason = ""
            
            if not has_personalized_model and feedback_count >= 10:
                should_train = True
                training_reason = f"Initial training ({feedback_count} interactions)"
            elif has_personalized_model and feedback_count % 50 == 0:
                should_train = True
                training_reason = f"Periodic retraining ({feedback_count} interactions)"
            elif has_personalized_model and reward < 0.3 and feedback_count >= 20:
                should_train = True
                training_reason = f"Performance drop (reward: {reward:.2f})"
            
            if should_train:
                print(f"\n🎓 AUTO-TRAINING TRIGGERED: {training_reason}")
                background_tasks.add_task(train_user_rl, user_id, total_timesteps=5000)
                training_info = {
                    "training_triggered": True,
                    "reason": training_reason,
                    "interactions_count": feedback_count,
                    "status": "training_in_background"
                }
            else:
                next_training = 50 * ((feedback_count // 50) + 1) if has_personalized_model else 10
                training_info = {
                    "training_triggered": False,
                    "has_personalized_model": has_personalized_model,
                    "current_interactions": feedback_count,
                    "next_training_at": next_training,
                    "interactions_until_training": next_training - feedback_count
                }
            
            # Learning analytics
            learning_analytics = {
                "reward_received": float(reward),
                "reward_improvement": float(reward_delta),
                "baseline_reward": float(baseline_reward),
                "total_interactions": feedback_count + 1,
                "model_confidence": "increasing" if reward > baseline_reward else "stable",
                "learning_status": "adapting" if abs(reward_delta) > 0.1 else "converged",
            }
            
            return PredictResp(
                model_used=mode,
                action=action_idx,
                action_name=req.manual_action,
                reward=reward,
                confidence=1.0,
                info={
                    "user_category": user_category,
                    "cognitive_load": float(cognitive_load),
                    "state_analysis": state_analysis,
                    "learning_analytics": learning_analytics,
                    "training_info": training_info,
                    "model_info": {
                        "type": mode,
                        "description": model_description,
                        "maturity": "mature" if mode == "rl" else "learning"
                    },
                    "feedback": {
                        "task_completed": task_completed,
                        "performance": "excellent" if reward > 0.9 else "good" if reward > 0.7 else "needs_improvement",
                        "encouragement": "Great job! 🎉" if task_completed else "Keep trying! 💪",
                    }
                }
            )
        
        # ===== CASE 2: Requesting action prediction =====
        else:
            print(f"   🔮 Predicting action")
            
            action_idx = 0
            confidence = 0.5
            
            # Use appropriate model based on mode
            if mode == "rl" and has_personalized_model:
                # Use personalized RL model
                print(f"   🧠 Using personalized RL model")
                try:
                    user_model = PPO.load(user_model_path)
                    obs = state_13d  # or state_16d based on your env
                    action_idx, _ = user_model.predict(obs, deterministic=True)
                    action_idx = int(action_idx)
                    confidence = 0.95
                    print(f"   ✅ RL prediction: {ACTION_NAMES[action_idx]}")
                except Exception as e:
                    print(f"   ⚠️ RL error: {e}, fallback to bandit")
                    mode = "bandit"
            
            if mode == "bandit":
                # Use contextual bandit
                print(f"   🎲 Using contextual bandit")
                try:
                    result = bandit_manager.select_action(state_16d)
                    if isinstance(result, tuple):
                        action_idx, confidence = result
                    else:
                        action_idx = int(result)
                    print(f"   ✅ Bandit prediction: {ACTION_NAMES[action_idx]}")
                except Exception as e:
                    print(f"   ⚠️ Bandit error: {e}")
                    action_idx = 0
            
            # Validate
            if action_idx is None or action_idx < 0 or action_idx >= len(ACTION_NAMES):
                action_idx = 0
            
            action_name = ACTION_NAMES[action_idx]
            
            # Get top 3 actions
            top_actions = [{"action": action_name, "confidence": float(confidence), "rank": 1}]
            try:
                if hasattr(bandit_manager, 'get_action_values'):
                    action_values = bandit_manager.get_action_values(state_16d)
                    sorted_indices = sorted(range(len(action_values)), key=lambda i: action_values[i], reverse=True)
                    top_actions = [
                        {"action": ACTION_NAMES[i], "confidence": float(action_values[i]), "rank": rank + 1}
                        for rank, i in enumerate(sorted_indices[:3])
                    ]
            except:
                pass
            
            print(f"   Predicted: {action_name} (confidence: {confidence:.4f})")
            
            # Log prediction
            background_tasks.add_task(
                log_user_interaction,
                user_id=user_id,
                state=state_13d.tolist(),
                action=action_idx,
                action_name=action_name,
                metrics=req.metrics or {},
                reward=None
            )
            
            return PredictResp(
                model_used=mode,
                action=action_idx,
                action_name=action_name,
                reward=None,
                confidence=float(confidence),
                info={
                    "user_category": user_category,
                    "cognitive_load": float(cognitive_load),
                    "state_analysis": state_analysis,
                    "top_actions": top_actions,
                    "model_info": {
                        "type": mode,
                        "description": model_description,
                        "maturity": "mature" if mode == "rl" else "learning",
                        "interactions": feedback_count,
                        "upgrade_at": "50 interactions" if mode == "bandit" and feedback_count < 50 else "Optimized"
                    },
                    "personalization": {
                        "layout_mode": "cards" if cognitive_load > 0.6 else "grid",
                        "show_descriptions": cognitive_load > 0.5,
                        "simplified_layout": cognitive_load > 0.6,
                    }
                }
            )
    
    except Exception as e:
        print(f"\n❌ ERROR: {type(e).__name__}: {str(e)}")
        import traceback
        traceback.print_exc()
        
        return PredictResp(
            model_used="error_fallback",
            action=0,
            action_name="SendMoney",
            reward=None,
            confidence=0.0,
            info={"error": str(e)}
        )


# -----------------------------
# Training Endpoints
# -----------------------------
from Reinforcement_model.train_ppo import train_user_model, train_global_model

def train_user_rl(user_id: str, total_timesteps: int = 5000):
    """
    Train personalized RL model for a user using their interaction history
    """
    try:
        print(f"\n{'='*80}")
        print(f"🎓 TRAINING USER MODEL: {user_id}")
        print(f"{'='*80}")
        
        # Load feedback data from MongoDB
        feedback_data = list(feedback_col.find({"user_id": user_id}).sort("timestamp", 1))
        
        if len(feedback_data) < 5:
            error_msg = f"Insufficient data: {len(feedback_data)} interactions (need at least 5)"
            print(f"❌ {error_msg}")
            raise HTTPException(status_code=400, detail=error_msg)
        
        print(f"📊 Training Data:")
        print(f"   Interactions: {len(feedback_data)}")
        
        # Calculate stats
        rewards = [fb.get("reward", 0.0) for fb in feedback_data]
        actions = [fb.get("action_idx", 0) for fb in feedback_data]
        avg_reward = sum(rewards) / len(rewards) if rewards else 0.0
        
        print(f"   Average reward: {avg_reward:.3f}")
        print(f"   Unique actions: {len(set(actions))}")
        
        # ✅ Create environment using NeuroAdaptEnv (it's already 13D!)
        print(f"\n🏗️ Creating training environment...")
        from Reinforcement_model.neuro_env import NeuroAdaptEnv
        
        env = NeuroAdaptEnv(
            max_steps=8,
            user_data=feedback_data  # ✅ Only pass user_data, no state_dim needed
        )
        
        print(f"   Observation space: {env.observation_space}")
        print(f"   Action space: {env.action_space}")
        
        # Train PPO model
        print(f"\n🧠 Initializing PPO model...")
        model = PPO(
            "MlpPolicy",
            env,
            learning_rate=0.0003,
            n_steps=min(2048, max(128, len(feedback_data) * 10)),
            batch_size=min(64, max(32, len(feedback_data))),
            n_epochs=10,
            verbose=0
        )
        
        print(f"🏋️  Training for {total_timesteps} timesteps...")
        model.learn(total_timesteps=total_timesteps, progress_bar=False)
        
        # Save model
        model_dir = "Reinforcement_model/models/users"
        os.makedirs(model_dir, exist_ok=True)
        model_path = f"{model_dir}/ppo_user_{user_id}"
        model.save(model_path)
        
        file_size = os.path.getsize(f"{model_path}.zip") / 1024
        
        print(f"\n✅ TRAINING COMPLETE!")
        print(f"   Model saved: {model_path}.zip")
        print(f"   File size: {file_size:.2f} KB")
        print(f"{'='*80}\n")
        
        # Store training record in MongoDB
        predictions_col.insert_one({
            "user_id": user_id,
            "event_type": "model_trained",
            "timestamp": datetime.utcnow(),
            "interactions_count": len(feedback_data),
            "timesteps": total_timesteps,
            "model_path": model_path,
            "avg_reward": avg_reward
        })
        
        return {
            "success": True,
            "user_id": user_id,
            "model_path": model_path,
            "interactions": len(feedback_data),
            "avg_reward": avg_reward
        }
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"\n❌ TRAINING FAILED!")
        print(f"   Error: {str(e)}")
        import traceback
        traceback.print_exc()
        print(f"{'='*80}\n")
        raise HTTPException(status_code=500, detail=f"Training failed: {str(e)}")


@app.post("/train_global_rl")
def train_global_rl(total_timesteps: int = 20000, min_samples: int = 100):
    """Retrain global RL model with all feedback"""
    feedback_data = list(feedback_col.find({}))
    
    if len(feedback_data) < min_samples:
        raise HTTPException(
            status_code=400,
            detail=f"Need at least {min_samples} feedback samples. Found {len(feedback_data)}"
        )

    try:
        model_path = train_global_model(
            feedback_data, 
            MODEL_PATH, 
            total_timesteps
        )
        
        # Reload global model
        global rl_model
        rl_model = PPO.load(MODEL_PATH)
        
        return {
            "message": "🌍 Global RL model retrained successfully",
            "path": model_path,
            "feedback_samples": len(feedback_data),
            "timesteps": total_timesteps
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Training failed: {str(e)}")




# -----------------------------
# Utility Endpoints
# -----------------------------
@app.post("/reset_user/{user_id}")
def reset_user(user_id: str):
    """Reset user's data and models"""
    reset_user_history(user_id, len(ACTION_NAMES))
    bandit_manager.user_prev_metrics.pop(user_id, None)
    bandit_manager.user_baselines.pop(user_id, None)
    
    if user_id in user_rl_models:
        del user_rl_models[user_id]
    
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    if os.path.exists(user_model_path):
        os.remove(user_model_path)
    
    return {"message": f"User {user_id} reset successfully"}


@app.get("/user_history/{user_id}")
def user_history(user_id: str, limit: int = 50):
    """Get user's interaction history"""
    feedback_logs = list(
        feedback_col.find({"user_id": user_id})
        .sort("timestamp", -1)
        .limit(limit)
    )
    predictions_logs = list(
        predictions_col.find({"user_id": user_id})
        .sort("timestamp", -1)
        .limit(limit)
    )

    for log in feedback_logs + predictions_logs:
        log["_id"] = str(log["_id"])

    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    has_personalized_model = os.path.exists(user_model_path)

    return {
        "user_id": user_id,
        "feedback": feedback_logs,
        "predictions": predictions_logs,
        "has_personalized_model": has_personalized_model,
        "total_feedback": len(feedback_logs),
        "total_predictions": len(predictions_logs)
    }

# Add this endpoint anywhere in your FastAPI app

@app.post("/admin/force_train/{user_id}")
async def force_train(user_id: str, background_tasks: BackgroundTasks):
    """Force training for a user"""
    
    # Count how many interactions this user has
    feedback_count = feedback_col.count_documents({"user_id": user_id})
    
    if feedback_count == 0:
        return {"error": "No data for this user"}
    
    print(f"🔥 Starting training for {user_id} with {feedback_count} interactions")
    
    # Start training in background
    background_tasks.add_task(train_user_rl, user_id, total_timesteps=5000)
    
    return {
        "status": "training_started",
        "user_id": user_id,
        "interactions": feedback_count
    }


@app.get("/health")
def health_check():
    """System health check"""
    return {
        "status": "healthy",
        "rl_model_loaded": rl_model is not None,
        "bandit_initialized": bandit_manager is not None,
        "database_connected": client is not None,
        "user_models_cached": len(user_rl_models),
        "state_dimension": STATE_DIM,
        "timestamp": datetime.utcnow().isoformat()
    }

# Add this to your main.py

from typing import Dict, Any, Optional, List
from datetime import datetime

# State dimension labels for clarity
STATE_LABELS = [
    "abandonment_rate",      # [0]
    "hesitation_time",       # [1]
    "dwell_time",           # [2]
    "task_switch_rate",     # [3]
    "error_rate",           # [4]
    "completion_time",      # [5]
    "navigation_depth",     # [6]
    "backtrack_count",      # [7]
    "help_requests",        # [8]
    "session_duration",     # [9]
    "focus_score",          # [10]
    "frustration_indicator", # [11]
    "engagement_level",     # [12]
]

def infer_category_from_state(state_13d: list) -> str:
    """
    Infer user category from normalized state vector
    
    Args:
        state_13d: 13D normalized state vector (values between 0-1)
    
    Returns:
        Category: "strong", "medium", or "weak"
    """
    if not state_13d or len(state_13d) < 13:
        return "unknown"
    
    try:
        # Calculate cognitive load from key indicators
        cognitive_load = (
            float(state_13d[0]) * 0.3 +   # abandonment_rate
            float(state_13d[3]) * 0.3 +   # task_switch_rate
            float(state_13d[4]) * 0.2 +   # error_rate
            float(state_13d[11]) * 0.2    # frustration_indicator
        )
        
        if cognitive_load < 0.3:
            return "strong"
        elif cognitive_load < 0.6:
            return "medium"
        else:
            return "weak"
    except (IndexError, TypeError, ValueError) as e:
        print(f"⚠️ Error calculating category: {e}")
        return "unknown"


@app.get("/debug/state/{user_id}")
def debug_state(user_id: str):
    """
    Visualize user's current state with detailed metrics breakdown
    
    Args:
        user_id: User ID to query
    
    Returns:
        Detailed state information including:
        - Raw state vector
        - Labeled dimensions
        - Cognitive load analysis
        - User category
        - Recent activity summary
    """
    try:
        # Get most recent prediction
        recent_prediction = predictions_col.find_one(
            {"user_id": user_id},
            sort=[("timestamp", -1)]
        )
        
        # Get most recent feedback
        recent_feedback = feedback_col.find_one(
            {"user_id": user_id},
            sort=[("timestamp", -1)]
        )
        
        if not recent_prediction and not recent_feedback:
            return {
                "error": "No data found",
                "user_id": user_id,
                "message": "User has no recorded interactions"
            }
        
        # Use the most recent state (prefer feedback over prediction)
        state_source = recent_feedback if recent_feedback else recent_prediction
        state = state_source.get("state", [])
        
        # Validate state vector
        if not state or len(state) != 13:
            return {
                "error": "Invalid state",
                "user_id": user_id,
                "state_length": len(state),
                "expected_length": 13,
                "message": "State vector has incorrect dimensions"
            }
        
        # Build labeled dimensions dict
        dimensions: Dict[str, float] = {}
        for i, label in enumerate(STATE_LABELS):
            try:
                dimensions[label] = round(float(state[i]), 4)
            except (IndexError, ValueError):
                dimensions[label] = None
        
        # Calculate cognitive load
        cognitive_load = (
            dimensions["abandonment_rate"] * 0.3 +
            dimensions["task_switch_rate"] * 0.3 +
            dimensions["error_rate"] * 0.2 +
            dimensions["frustration_indicator"] * 0.2
        )
        
        # Get user category
        user_category = infer_category_from_state(state)
        
        # Get activity summary
        total_predictions = predictions_col.count_documents({"user_id": user_id})
        total_feedback = feedback_col.count_documents({"user_id": user_id})
        
        # Get recent actions
        recent_actions = list(
            predictions_col.find(
                {"user_id": user_id}
            ).sort("timestamp", -1).limit(5)
        )
        
        action_history = [
            {
                "action": doc.get("action_name", "unknown"),
                "timestamp": doc.get("timestamp").isoformat() if doc.get("timestamp") else None,
                "mode": doc.get("mode", "unknown")
            }
            for doc in recent_actions
        ]
        
        # Check for personalized model
        user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
        has_personalized_model = os.path.exists(user_model_path)
        
        return {
            "user_id": user_id,
            "timestamp": state_source.get("timestamp").isoformat() if state_source.get("timestamp") else None,
            "data_source": "feedback" if recent_feedback else "prediction",
            
            # State vector analysis
            "state_analysis": {
                "raw_vector": [round(v, 4) for v in state],
                "dimensions": dimensions,
                "valid": all(0 <= v <= 1 for v in state),
                "dimension_count": len(state)
            },
            
            # Cognitive load breakdown
            "cognitive_load": {
                "score": round(cognitive_load, 4),
                "category": user_category,
                "level": "high" if cognitive_load > 0.6 else "medium" if cognitive_load > 0.3 else "low",
                "components": {
                    "abandonment": round(dimensions["abandonment_rate"], 4),
                    "task_switching": round(dimensions["task_switch_rate"], 4),
                    "errors": round(dimensions["error_rate"], 4),
                    "frustration": round(dimensions["frustration_indicator"], 4)
                }
            },
            
            # Behavioral indicators
            "behavioral_indicators": {
                "focus": {
                    "score": dimensions["focus_score"],
                    "status": "good" if dimensions["focus_score"] > 0.7 else "needs_improvement"
                },
                "engagement": {
                    "score": dimensions["engagement_level"],
                    "status": "high" if dimensions["engagement_level"] > 0.7 else "moderate" if dimensions["engagement_level"] > 0.4 else "low"
                },
                "help_seeking": {
                    "score": dimensions["help_requests"],
                    "status": "frequent" if dimensions["help_requests"] > 0.6 else "occasional" if dimensions["help_requests"] > 0.3 else "rare"
                }
            },
            
            # Activity summary
            "activity_summary": {
                "total_predictions": total_predictions,
                "total_feedback": total_feedback,
                "has_personalized_model": has_personalized_model,
                "recent_actions": action_history
            },
            
            # UI recommendations based on current state
            "ui_recommendations": {
                "show_descriptions": cognitive_load > 0.5,
                "simplified_layout": cognitive_load > 0.6,
                "enable_ai_assistant": dimensions["task_switch_rate"] > 0.7 or dimensions["help_requests"] > 0.6,
                "emergency_mode": cognitive_load > 0.8
            }
        }
        
    except Exception as e:
        import traceback
        return {
            "error": "Internal error",
            "user_id": user_id,
            "message": str(e),
            "traceback": traceback.format_exc()
        }


@app.get("/debug/compare/{user_id}")
def debug_compare_states(user_id: str, limit: int = 10):
    """
    Compare state evolution over time for a user
    
    Args:
        user_id: User ID to query
        limit: Number of recent states to compare (default 10)
    
    Returns:
        Time series of state vectors with trend analysis
    """
    try:
        # Get recent predictions
        recent = list(
            predictions_col.find(
                {"user_id": user_id}
            ).sort("timestamp", -1).limit(limit)
        )
        
        if not recent:
            return {"error": "No data", "user_id": user_id}
        
        states_over_time = []
        for doc in reversed(recent):  # Show oldest to newest
            state = doc.get("state", [])
            if len(state) == 13:
                states_over_time.append({
                    "timestamp": doc.get("timestamp").isoformat() if doc.get("timestamp") else None,
                    "action": doc.get("action_name", "unknown"),
                    "cognitive_load": round(
                        state[0] * 0.3 + state[3] * 0.3 + state[4] * 0.2 + state[11] * 0.2,
                        4
                    ),
                    "task_switch_rate": round(state[3], 4),
                    "engagement": round(state[12], 4),
                    "frustration": round(state[11], 4)
                })
        
        # Calculate trends
        if len(states_over_time) >= 2:
            first = states_over_time[0]
            last = states_over_time[-1]
            
            trends = {
                "cognitive_load": "increasing" if last["cognitive_load"] > first["cognitive_load"] else "decreasing",
                "engagement": "increasing" if last["engagement"] > first["engagement"] else "decreasing",
                "task_switching": "increasing" if last["task_switch_rate"] > first["task_switch_rate"] else "decreasing"
            }
        else:
            trends = {"message": "Insufficient data for trend analysis"}
        
        return {
            "user_id": user_id,
            "states_over_time": states_over_time,
            "trends": trends,
            "summary": {
                "total_interactions": len(states_over_time),
                "avg_cognitive_load": round(
                    sum(s["cognitive_load"] for s in states_over_time) / len(states_over_time),
                    4
                ),
                "avg_engagement": round(
                    sum(s["engagement"] for s in states_over_time) / len(states_over_time),
                    4
                )
            }
        }
        
    except Exception as e:
        import traceback
        return {
            "error": str(e),
            "traceback": traceback.format_exc()
        }


@app.get("/debug/validate/{user_id}")
def debug_validate_state(user_id: str):
    """
    Validate state vector integrity for a user
    
    Returns validation report highlighting any issues
    """
    try:
        # Get all predictions for user
        all_predictions = list(predictions_col.find({"user_id": user_id}))
        all_feedback = list(feedback_col.find({"user_id": user_id}))
        
        if not all_predictions and not all_feedback:
            return {"error": "No data", "user_id": user_id}
        
        validation_report = {
            "user_id": user_id,
            "total_predictions": len(all_predictions),
            "total_feedback": len(all_feedback),
            "issues": []
        }
        
        # Check predictions
        for i, doc in enumerate(all_predictions):
            state = doc.get("state", [])
            
            if len(state) != 13:
                validation_report["issues"].append({
                    "type": "dimension_mismatch",
                    "collection": "predictions",
                    "index": i,
                    "expected": 13,
                    "actual": len(state),
                    "timestamp": doc.get("timestamp")
                })
            
            # Check value ranges
            for j, val in enumerate(state):
                if not (0 <= val <= 1):
                    validation_report["issues"].append({
                        "type": "value_out_of_range",
                        "collection": "predictions",
                        "index": i,
                        "dimension": STATE_LABELS[j] if j < len(STATE_LABELS) else f"dim_{j}",
                        "value": val,
                        "timestamp": doc.get("timestamp")
                    })
        
        # Check feedback
        for i, doc in enumerate(all_feedback):
            state = doc.get("state", [])
            
            if len(state) != 13:
                validation_report["issues"].append({
                    "type": "dimension_mismatch",
                    "collection": "feedback",
                    "index": i,
                    "expected": 13,
                    "actual": len(state),
                    "timestamp": doc.get("timestamp")
                })
        
        validation_report["is_valid"] = len(validation_report["issues"]) == 0
        validation_report["issue_count"] = len(validation_report["issues"])
        
        return validation_report
        
    except Exception as e:
        import traceback
        return {
            "error": str(e),
            "traceback": traceback.format_exc()
        }






# -----------------------------
# MCP Endpoint
# -----------------------------
@app.post("/mcp")
def mcp_endpoint(request: dict):
    """Natural language interface for action suggestions"""
    user_id = request.get("user_id")
    text = request.get("text", "").lower()
    
    intent_map = {
        "send": "SendMoney",
        "transfer": "SendMoney",
        "pay": "SendMoney",
        "receive": "ReceiveMoney",
        "balance": "Balance",
        "history": "History",
        "link": "LinkPayment",
        "card": "LinkPayment",
        "security": "Security",
        "notification": "Notifications",
    }
    
    action_name = None
    for keyword, action in intent_map.items():
        if keyword in text:
            action_name = action
            break
    
    if action_name:
        return {
            "action_name": action_name,
            "confidence": 0.85,
            "raw_text": text
        }
    
    return {
        "action_name": "unknown",
        "confidence": 0.0,
        "raw_text": text
    }


# Add this to main.py for real-time training monitoring

from collections import deque
import threading
import time

# Global training status tracker
training_status = {
    "active": False,
    "user_id": None,
    "progress": 0,
    "current_step": 0,
    "total_steps": 0,
    "losses": deque(maxlen=100),
    "rewards": deque(maxlen=100),
    "start_time": None,
    "eta_seconds": None
}

training_lock = threading.Lock()


@app.get("/training_status/{user_id}")
def get_training_status(user_id: str = None):
    """
    Get current training status
    
    Returns real-time progress information if training is active
    """
    with training_lock:
        status = dict(training_status)
        
        if status["active"] and status["user_id"] == user_id:
            elapsed = time.time() - status["start_time"]
            
            return {
                "training_active": True,
                "user_id": user_id,
                "progress_percent": status["progress"],
                "current_step": status["current_step"],
                "total_steps": status["total_steps"],
                "elapsed_seconds": elapsed,
                "eta_seconds": status["eta_seconds"],
                "recent_losses": list(status["losses"])[-10:] if status["losses"] else [],
                "recent_rewards": list(status["rewards"])[-10:] if status["rewards"] else [],
                "avg_loss": np.mean(status["losses"]) if status["losses"] else None,
                "avg_reward": np.mean(status["rewards"]) if status["rewards"] else None
            }
        else:
            return {
                "training_active": False,
                "user_id": user_id,
                "message": "No active training"
            }


@app.post("/preview_training/{user_id}")
def preview_training(user_id: str):
    """
    Preview what training would look like without actually training
    
    Shows:
    - Training data matrix
    - Expected training configuration
    - Estimated training time
    - Model comparison (before vs after expected changes)
    """
    feedback_data = list(feedback_col.find({"user_id": user_id}).sort("timestamp", 1))
    
    if len(feedback_data) < 10:
        return {
            "error": "Insufficient data",
            "samples_available": len(feedback_data),
            "samples_required": 10
        }
    
    # Print preview to terminal
    print("\n" + "🔮"*40)
    print(f"🔮 TRAINING PREVIEW FOR USER {user_id}")
    print("🔮"*40 + "\n")
    
    # Analyze data
    analysis = analyze_training_data(feedback_data)
    print_training_matrix(feedback_data, user_id)
    
    # Estimate training time
    avg_time_per_1k_steps = 5  # seconds (approximate)
    estimated_time = (5000 * avg_time_per_1k_steps) / 1000
    
    print(f"\n⏱️  Estimated Training Time: {estimated_time:.1f} seconds (~{estimated_time/60:.1f} minutes)")
    print(f"📊 Training Configuration:")
    print(f"   • Algorithm: PPO (Proximal Policy Optimization)")
    print(f"   • Base model: Global RL model")
    print(f"   • Total timesteps: 5000")
    print(f"   • Batch size: 64")
    print(f"   • Learning rate: 3e-4")
    
    # Check if user already has a model
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    has_existing_model = os.path.exists(user_model_path)
    
    if has_existing_model:
        print(f"\n⚠️  Existing model found - will be overwritten")
        print(f"   Current model size: {os.path.getsize(user_model_path) / 1024:.2f} KB")
    else:
        print(f"\n✨ New personalized model will be created")
    
    print("\n" + "🔮"*40 + "\n")
    
    return {
        "user_id": user_id,
        "preview": {
            "data_analysis": analysis,
            "training_config": {
                "algorithm": "PPO",
                "total_timesteps": 5000,
                "estimated_duration_seconds": estimated_time,
                "base_model": "global_rl"
            },
            "model_info": {
                "has_existing_model": has_existing_model,
                "model_path": user_model_path
            }
        },
        "ready_to_train": True,
        "recommendation": "Data looks good for training" if len(feedback_data) >= 20 else "Consider collecting more data for better results"
    }


@app.get("/training_history/{user_id}")
def get_training_history(user_id: str):
    """
    Get historical training information for a user
    
    Shows:
    - When model was last trained
    - Training data used
    - Performance metrics over time
    """
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    
    if not os.path.exists(user_model_path):
        return {
            "error": "No trained model found",
            "user_id": user_id,
            "has_model": False
        }
    
    # Get model file stats
    model_stat = os.stat(user_model_path)
    model_created = datetime.fromtimestamp(model_stat.st_ctime)
    model_modified = datetime.fromtimestamp(model_stat.st_mtime)
    model_size = model_stat.st_size
    
    # Get feedback data used for training
    feedback_data = list(feedback_col.find({
        "user_id": user_id,
        "timestamp": {"$lte": model_modified}
    }).sort("timestamp", 1))
    
    # Get recent predictions using the model
    recent_predictions = list(
        predictions_col.find({
            "user_id": user_id,
            "model_type": "personalized_rl",
            "timestamp": {"$gte": model_modified}
        }).sort("timestamp", -1).limit(50)
    )
    
    # Calculate performance metrics
    if recent_predictions:
        rewards = [p.get("reward", 0) for p in recent_predictions if p.get("reward") is not None]
        confidences = [p.get("confidence", 0) for p in recent_predictions if p.get("confidence") is not None]
        
        performance = {
            "predictions_made": len(recent_predictions),
            "avg_reward": float(np.mean(rewards)) if rewards else None,
            "avg_confidence": float(np.mean(confidences)) if confidences else None,
            "actions_taken": {
                p.get("action_name", "unknown"): 1 
                for p in recent_predictions
            }
        }
    else:
        performance = {
            "predictions_made": 0,
            "message": "No predictions made since training"
        }
    
    print(f"\n📜 Training History for User {user_id}")
    print("="*80)
    print(f"Model created:  {model_created.isoformat()}")
    print(f"Last modified:  {model_modified.isoformat()}")
    print(f"Model size:     {model_size / 1024:.2f} KB")
    print(f"Training data:  {len(feedback_data)} samples")
    print(f"Predictions:    {performance['predictions_made']} since training")
    if performance.get('avg_reward'):
        print(f"Avg reward:     {performance['avg_reward']:.3f}")
    print("="*80 + "\n")
    
    return {
        "user_id": user_id,
        "has_model": True,
        "model_info": {
            "path": user_model_path,
            "created": model_created.isoformat(),
            "last_modified": model_modified.isoformat(),
            "size_kb": model_size / 1024,
            "training_samples": len(feedback_data)
        },
        "performance": performance
    }


@app.post("/compare_models/{user_id}")
def compare_models(user_id: str, test_states: List[List[float]] = None):
    """
    Compare global model vs personalized model predictions
    
    Args:
        user_id: User ID
        test_states: Optional list of 13D states to test (uses recent states if not provided)
    
    Returns:
        Comparison of predictions between models
    """
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    
    if not os.path.exists(user_model_path):
        return {
            "error": "No personalized model found",
            "user_id": user_id
        }
    
    # Load both models
    try:
        user_model = PPO.load(user_model_path)
        global_model = rl_model
        
        if global_model is None:
            return {
                "error": "Global model not loaded",
                "user_id": user_id
            }
        
        # Get test states
        if test_states is None:
            # Use recent feedback states
            recent_feedback = list(
                feedback_col.find({"user_id": user_id})
                .sort("timestamp", -1)
                .limit(10)
            )
            test_states = [f.get("state", []) for f in recent_feedback if len(f.get("state", [])) == 13]
        
        if not test_states:
            return {
                "error": "No test states available",
                "user_id": user_id
            }
        
        # Compare predictions
        comparisons = []
        
        print("\n" + "⚖️"*40)
        print(f"⚖️  MODEL COMPARISON FOR USER {user_id}")
        print("⚖️"*40 + "\n")
        print(f"Testing {len(test_states)} states...\n")
        print("-"*80)
        print(f"{'State #':<10} {'Global Model':<25} {'Personal Model':<25} {'Match':<10}")
        print("-"*80)
        
        match_count = 0
        
        for i, state in enumerate(test_states):
            state_array = np.array(state, dtype=np.float32)
            
            # Global model prediction
            global_action, _ = global_model.predict(state_array, deterministic=True)
            global_action = int(global_action)
            global_action_name = ACTION_NAMES.get(global_action, "unknown")
            
            # Personalized model prediction
            user_action, _ = user_model.predict(state_array, deterministic=True)
            user_action = int(user_action)
            user_action_name = ACTION_NAMES.get(user_action, "unknown")
            
            match = global_action == user_action
            if match:
                match_count += 1
            
            print(f"{i+1:<10} {global_action_name:<25} {user_action_name:<25} {'✓' if match else '✗':<10}")
            
            # Get confidence scores
            try:
                obs = np.expand_dims(state_array, 0)
                
                global_dist = global_model.policy.get_distribution(obs)
                global_probs = global_dist.distribution.probs.detach().cpu().numpy().flatten()
                global_confidence = float(global_probs[global_action])
                
                user_dist = user_model.policy.get_distribution(obs)
                user_probs = user_dist.distribution.probs.detach().cpu().numpy().flatten()
                user_confidence = float(user_probs[user_action])
            except:
                global_confidence = None
                user_confidence = None
            
            comparisons.append({
                "state_index": i,
                "state": state[:5],  # First 5 dimensions for brevity
                "global_model": {
                    "action": global_action,
                    "action_name": global_action_name,
                    "confidence": global_confidence
                },
                "personalized_model": {
                    "action": user_action,
                    "action_name": user_action_name,
                    "confidence": user_confidence
                },
                "predictions_match": match
            })
        
        agreement_rate = (match_count / len(test_states)) * 100
        
        print("-"*80)
        print(f"\n📊 Agreement Rate: {match_count}/{len(test_states)} ({agreement_rate:.1f}%)")
        
        if agreement_rate < 30:
            interpretation = "🎯 Highly personalized - significant divergence from global model"
        elif agreement_rate < 60:
            interpretation = "📈 Moderately personalized - some unique preferences learned"
        else:
            interpretation = "🤝 Similar to global model - may need more training data"
        
        print(f"💡 Interpretation: {interpretation}")
        print("\n" + "⚖️"*40 + "\n")
        
        return {
            "user_id": user_id,
            "comparison": {
                "total_tests": len(test_states),
                "predictions_match": match_count,
                "agreement_rate": agreement_rate,
                "interpretation": interpretation
            },
            "detailed_results": comparisons
        }
        
    except Exception as e:
        import traceback
        return {
            "error": str(e),
            "traceback": traceback.format_exc()
        }


@app.get("/model_diagnostics/{user_id}")
def model_diagnostics(user_id: str):
    """
    Run comprehensive diagnostics on user's personalized model
    
    Checks:
    - Model file integrity
    - Training data quality
    - Prediction consistency
    - Performance metrics
    """
    print("\n" + "🔧"*40)
    print(f"🔧 RUNNING MODEL DIAGNOSTICS FOR USER {user_id}")
    print("🔧"*40 + "\n")
    
    diagnostics = {
        "user_id": user_id,
        "timestamp": datetime.utcnow().isoformat(),
        "checks": {}
    }
    
    # Check 1: Model file exists
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    model_exists = os.path.exists(user_model_path)
    
    print(f"1️⃣  Model File Check: {'✅ PASS' if model_exists else '❌ FAIL'}")
    diagnostics["checks"]["model_exists"] = model_exists
    
    if not model_exists:
        print(f"   Model not found at: {user_model_path}\n")
        diagnostics["overall_status"] = "FAIL"
        return diagnostics
    
    print(f"   Location: {user_model_path}")
    print(f"   Size: {os.path.getsize(user_model_path) / 1024:.2f} KB\n")
    
    # Check 2: Model loads successfully
    try:
        test_model = PPO.load(user_model_path)
        model_loads = True
        print(f"2️⃣  Model Loading Check: ✅ PASS")
        print(f"   Successfully loaded model\n")
    except Exception as e:
        model_loads = False
        print(f"2️⃣  Model Loading Check: ❌ FAIL")
        print(f"   Error: {str(e)}\n")
        diagnostics["checks"]["model_loads"] = False
        diagnostics["overall_status"] = "FAIL"
        return diagnostics
    
    diagnostics["checks"]["model_loads"] = True
    
    # Check 3: Training data quality
    feedback_data = list(feedback_col.find({"user_id": user_id}))
    
    print(f"3️⃣  Training Data Check:")
    print(f"   Total samples: {len(feedback_data)}")
    
    valid_states = [f for f in feedback_data if len(f.get("state", [])) == 13]
    print(f"   Valid 13D states: {len(valid_states)}")
    
    data_quality = len(valid_states) / len(feedback_data) if feedback_data else 0
    print(f"   Data quality: {data_quality * 100:.1f}%")
    
    diagnostics["checks"]["training_data"] = {
        "total_samples": len(feedback_data),
        "valid_samples": len(valid_states),
        "quality_score": data_quality
    }
    
    if len(valid_states) < 10:
        print(f"   ⚠️  WARNING: Low sample count (minimum 10 recommended)")
    else:
        print(f"   ✅ Sample count adequate\n")
    
    # Check 4: Prediction consistency
    print(f"4️⃣  Prediction Consistency Check:")
    
    if valid_states:
        test_state = np.array(valid_states[0].get("state"), dtype=np.float32)
        
        # Run prediction 5 times
        predictions = []
        for _ in range(5):
            action, _ = test_model.predict(test_state, deterministic=True)
            predictions.append(int(action))
        
        unique_predictions = len(set(predictions))
        is_deterministic = unique_predictions == 1
        
        print(f"   Deterministic: {'✅ YES' if is_deterministic else '⚠️  NO'}")
        print(f"   Predictions: {predictions}")
        
        diagnostics["checks"]["consistency"] = {
            "is_deterministic": is_deterministic,
            "unique_predictions": unique_predictions
        }
        
        if not is_deterministic:
            print(f"   ⚠️  Model producing variable outputs\n")
        else:
            print(f"   ✅ Model producing consistent outputs\n")
    
    # Check 5: Recent performance
    print(f"5️⃣  Performance Check:")
    
    recent_predictions = list(
        predictions_col.find({
            "user_id": user_id,
            "model_type": "personalized_rl"
        }).sort("timestamp", -1).limit(20)
    )
    
    print(f"   Recent predictions: {len(recent_predictions)}")
    
    if recent_predictions:
        rewards = [p.get("reward", 0) for p in recent_predictions if p.get("reward") is not None]
        
        if rewards:
            avg_reward = np.mean(rewards)
            print(f"   Average reward: {avg_reward:.3f}")
            print(f"   Reward range: [{min(rewards):.2f}, {max(rewards):.2f}]")
            
            performance_status = "Good" if avg_reward > 0 else "Needs improvement"
            print(f"   Status: {performance_status}\n")
            
            diagnostics["checks"]["performance"] = {
                "recent_predictions": len(recent_predictions),
                "avg_reward": float(avg_reward),
                "status": performance_status
            }
        else:
            print(f"   ⚠️  No reward data available\n")
            diagnostics["checks"]["performance"] = {"status": "No data"}
    else:
        print(f"   ℹ️  No predictions made yet\n")
        diagnostics["checks"]["performance"] = {"status": "No predictions"}
    
    # Overall status
    all_checks_pass = (
        model_exists and 
        model_loads and 
        len(valid_states) >= 10 and
        data_quality > 0.8
    )
    
    diagnostics["overall_status"] = "PASS" if all_checks_pass else "WARNING"
    
    print("="*80)
    print(f"🎯 Overall Status: {diagnostics['overall_status']}")
    print("="*80 + "\n")
    
    return diagnostics


@app.post("/trigger_auto_training")
def trigger_auto_training(min_feedback: int = 15):
    """
    Automatically train models for users with sufficient feedback
    
    Checks all users and trains those with enough data
    """
    print("\n" + "🤖"*40)
    print(f"🤖 AUTO-TRAINING TRIGGER")
    print("🤖"*40 + "\n")
    
    # Get user feedback counts
    pipeline = [
        {"$group": {
            "_id": "$user_id",
            "count": {"$sum": 1}
        }},
        {"$match": {"count": {"$gte": min_feedback}}}
    ]
    
    users_ready = list(feedback_col.aggregate(pipeline))
    
    print(f"📊 Found {len(users_ready)} users with ≥{min_feedback} feedback samples\n")
    
    results = []
    
    for user_data in users_ready:
        user_id = user_data["_id"]
        sample_count = user_data["count"]
        
        # Check if user already has a recent model
        user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
        
        if os.path.exists(user_model_path):
            model_age = datetime.now() - datetime.fromtimestamp(os.path.getmtime(user_model_path))
            
            # Skip if model was trained in last 24 hours
            if model_age.total_seconds() < 86400:
                print(f"⏭️  Skipping user {user_id} - model trained {model_age.total_seconds()/3600:.1f}h ago")
                results.append({
                    "user_id": user_id,
                    "status": "skipped",
                    "reason": "recent_model",
                    "model_age_hours": model_age.total_seconds() / 3600
                })
                continue
        
        print(f"🎓 Training model for user {user_id} ({sample_count} samples)...")
        
        try:
            # Train the model
            train_result = train_user_rl(user_id, total_timesteps=5000)
            
            results.append({
                "user_id": user_id,
                "status": "success",
                "samples": sample_count,
                "details": train_result
            })
            
            print(f"   ✅ Successfully trained\n")
            
        except Exception as e:
            print(f"   ❌ Training failed: {str(e)}\n")
            results.append({
                "user_id": user_id,
                "status": "failed",
                "error": str(e)
            })
    
    print("="*80)
    print(f"🎯 Auto-training completed")
    print(f"   • Total candidates: {len(users_ready)}")
    print(f"   • Successfully trained: {sum(1 for r in results if r['status'] == 'success')}")
    print(f"   • Skipped: {sum(1 for r in results if r['status'] == 'skipped')}")
    print(f"   • Failed: {sum(1 for r in results if r['status'] == 'failed')}")
    print("="*80 + "\n")
    
    return {
        "total_candidates": len(users_ready),
        "results": results,
        "summary": {
            "success": sum(1 for r in results if r["status"] == "success"),
            "skipped": sum(1 for r in results if r["status"] == "skipped"),
            "failed": sum(1 for r in results if r["status"] == "failed")
        }
    }