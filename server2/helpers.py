# helpers.py - FIXED FOR 13D STATE VECTORS
import numpy as np
from typing import Dict, Any, List, Optional
from datetime import datetime
import os
import json


# -----------------------------
# User Interaction Logging - FIXED
# -----------------------------
def log_user_interaction(
    user_id: str,
    state: List[float],
    action: int,
    action_name: str,
    metrics: Optional[Dict[str, Any]] = None,  # ✅ Optional
    reward: Optional[float] = None,            # ✅ Optional
):
    """
    Log user interaction to local file for debugging/analysis
    
    Args:
        user_id: User identifier
        state: 13D state vector
        action: Action index (0-6)
        action_name: Human-readable action name
        metrics: Optional metrics dictionary
        reward: Optional reward value (None for predictions, float for completed actions)
    """
    try:
        log_dir = "logs/user_interactions"
        os.makedirs(log_dir, exist_ok=True)

        log_entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "user_id": user_id,
            "state": state,
            "state_dim": len(state),
            "action": action,
            "action_name": action_name,
            "metrics": metrics or {},
            "reward": reward,
            "is_prediction": reward is None,
        }

        # Append to user-specific log file
        log_file = os.path.join(log_dir, f"{user_id}.jsonl")
        with open(log_file, 'a', encoding='utf-8') as f:
            f.write(json.dumps(log_entry) + '\n')
        
        log_type = "Prediction" if reward is None else f"Action (reward: {reward})"
        print(f"   📝 Logged {log_type} for user {user_id}: {action_name}")
    
    except Exception as e:
        print(f"   ⚠️ Logging error: {e}")


# -----------------------------
# Reset User History
# -----------------------------
def reset_user_history(user_id: str, n_actions: int):
    """
    Reset user's interaction history (useful for testing)
    """
    log_file = f"logs/user_interactions/{user_id}.jsonl"
    if os.path.exists(log_file):
        os.remove(log_file)
        print(f"✅ Deleted history for user: {user_id}")

    # Also remove user model if exists
    user_model_path = f"Reinforcement_model/models/users/ppo_user_{user_id}.zip"
    if os.path.exists(user_model_path):
        os.remove(user_model_path)
        print(f"✅ Deleted personalized model for user: {user_id}")


# -----------------------------
# State Vector Validation - FIXED TO 13D
# -----------------------------
def validate_state_vector(state: List[float], expected_length: int = 13) -> bool:
    """
    Validate that state vector has correct format (13 metrics)
    """
    if len(state) != expected_length:
        return False

    # Check all values are between 0 and 1
    if not all(0 <= val <= 1 for val in state):
        return False

    return True


# -----------------------------
# Metrics Analysis
# -----------------------------
def analyze_user_metrics(feedback_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Analyze user's feedback data to get insights
    """
    if not feedback_data:
        return {"error": "No feedback data available"}

    rewards = [fb.get('reward', 0) for fb in feedback_data]
    actions = [fb.get('action_idx', 0) for fb in feedback_data]

    # Action distribution
    action_counts = {}
    for action in actions:
        action_counts[action] = action_counts.get(action, 0) + 1

    # Metrics aggregation
    metrics_summary = {
        "total_interactions": len(feedback_data),
        "mean_reward": float(np.mean(rewards)),
        "std_reward": float(np.std(rewards)),
        "min_reward": float(np.min(rewards)),
        "max_reward": float(np.max(rewards)),
        "action_distribution": action_counts,
        "most_common_action": max(action_counts.items(), key=lambda x: x[1])[0] if action_counts else None,
    }

    # Extract metrics if available
    if feedback_data[0].get('metrics'):
        metrics_keys = feedback_data[0]['metrics'].keys()
        for key in metrics_keys:
            values = [fb['metrics'].get(key, 0) for fb in feedback_data if fb.get('metrics')]
            if values:
                metrics_summary[f"avg_{key}"] = float(np.mean(values))

    return metrics_summary


# -----------------------------
# State Normalization - UPDATED FOR 13 METRICS
# -----------------------------
def normalize_state(raw_state: Dict[str, float]) -> List[float]:
    """
    Normalize raw metrics into 13D state vector (0-1 scale)
    """
    # Define normalization ranges for each of 13 metrics
    metric_names = [
        "t_interaction", "t_hesitation", "t_completion", "actions_count",
        "abandonment_rate", "error_rate", "repeats", "feedback_score",
        "search_time", "ui_clicks", "task_switch_rate", "task_progress_rate",
        "sensory_response"
    ]

    norm_ranges = {
        "t_interaction": 5.0,         # seconds per action
        "t_hesitation": 10.0,         # seconds
        "t_completion": 120.0,        # seconds
        "actions_count": 50.0,        # max actions
        "abandonment_rate": 1.0,
        "error_rate": 1.0,
        "repeats": 1.0,
        "feedback_score": 1.0,
        "search_time": 30.0,          # seconds
        "ui_clicks": 50.0,            # max clicks
        "task_switch_rate": 1.0,
        "task_progress_rate": 1.0,
        "sensory_response": 1.0,
    }

    normalized = []
    for key in metric_names:
        max_val = norm_ranges.get(key, 1.0)
        value = raw_state.get(key, 0)
        normalized.append(min(value / max_val, 1.0))

    return normalized


# -----------------------------
# Training Data Preparation
# -----------------------------
def prepare_training_data(feedback_data: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Prepare feedback data for training by cleaning and validating
    """
    clean_data = []

    for fb in feedback_data:
        # Skip entries without required fields
        if 'state' not in fb or 'action_idx' not in fb:
            continue

        # Validate state vector (13D)
        if not validate_state_vector(fb['state'], expected_length=13):
            continue

        # Create clean entry
        clean_entry = {
            "state": fb['state'][:13],  # Ensure only 13 metrics
            "action_idx": fb['action_idx'],
            "action_name": fb.get('action_name', 'unknown'),
            "metrics": fb.get('metrics', {}),
            "reward": fb.get('reward', 0.0),
            "timestamp": fb.get('timestamp', datetime.utcnow().isoformat()),
        }

        clean_data.append(clean_entry)

    return clean_data


# -----------------------------
# Model Performance Tracking
# -----------------------------
class ModelPerformanceTracker:
    """Track model performance over time"""

    def __init__(self, model_name: str):
        self.model_name = model_name
        self.history = []
        self.log_file = f"logs/model_performance/{model_name}.json"
        os.makedirs(os.path.dirname(self.log_file), exist_ok=True)
        self._load_history()

    def _load_history(self):
        """Load existing history"""
        if os.path.exists(self.log_file):
            with open(self.log_file, 'r') as f:
                self.history = json.load(f)

    def _save_history(self):
        """Save history to file"""
        with open(self.log_file, 'w') as f:
            json.dump(self.history, f, indent=2)

    def log_training(self, metrics: Dict[str, Any]):
        """Log training metrics"""
        entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "type": "training",
            **metrics
        }
        self.history.append(entry)
        self._save_history()

    def log_prediction(self, accuracy: float, confidence: float):
        """Log prediction metrics"""
        entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "type": "prediction",
            "accuracy": accuracy,
            "confidence": confidence
        }
        self.history.append(entry)
        self._save_history()

    def get_summary(self) -> Dict[str, Any]:
        """Get performance summary"""
        if not self.history:
            return {"message": "No performance data available"}

        training_entries = [e for e in self.history if e['type'] == 'training']
        prediction_entries = [e for e in self.history if e['type'] == 'prediction']

        summary = {
            "model_name": self.model_name,
            "total_trainings": len(training_entries),
            "total_predictions": len(prediction_entries),
            "last_training": training_entries[-1] if training_entries else None,
            "avg_prediction_confidence": np.mean([e['confidence'] for e in prediction_entries]) if prediction_entries else None
        }

        return summary


# -----------------------------
# Export Functions
# -----------------------------
def export_user_data(user_id: str, output_dir: str = "exports") -> str:
    """
    Export all user data to JSON file
    """
    os.makedirs(output_dir, exist_ok=True)

    # Read user logs
    log_file = f"logs/user_interactions/{user_id}.jsonl"
    user_data = []

    if os.path.exists(log_file):
        with open(log_file, 'r') as f:
            for line in f:
                user_data.append(json.loads(line))

    # Export to file
    export_path = os.path.join(output_dir, f"{user_id}_export.json")
    with open(export_path, 'w') as f:
        json.dump({
            "user_id": user_id,
            "export_date": datetime.utcnow().isoformat(),
            "total_interactions": len(user_data),
            "interactions": user_data
        }, f, indent=2)

    return export_path
