# Reinforcement_model/train_ppo.py
import os
import numpy as np
from stable_baselines3 import PPO
from stable_baselines3.common.vec_env import DummyVecEnv
from stable_baselines3.common.callbacks import EvalCallback
from Reinforcement_model.neuro_env import NeuroAdaptEnv

# -----------------------------
# Custom Feedback-Based Environment
# -----------------------------
class FeedbackBasedEnv(NeuroAdaptEnv):
    """
    Extension of NeuroAdaptEnv that uses real user feedback data
    to initialize states and compute realistic rewards
    """
    def __init__(self, feedback_data, max_steps=8, random_seed=None):
        super().__init__(max_steps=max_steps, random_seed=random_seed)
        self.feedback_data = feedback_data
        self.current_feedback_idx = 0
        
    def reset(self, *, seed=None, options=None):
        """Reset using real feedback data if available"""
        super().reset(seed=seed)
        
        if self.feedback_data and len(self.feedback_data) > 0:
            # Sample a random feedback entry
            feedback = self.feedback_data[np.random.randint(0, len(self.feedback_data))]
            
            # Extract state if available
            if 'state' in feedback and feedback['state']:
                state_arr = np.array(feedback['state'][:self.metric_dim], dtype=np.float32)
                state_arr = np.clip(state_arr, 0.0, 1.0)
                
                # Reconstruct metrics from state
                metrics = {name: float(state_arr[i]) for i, name in enumerate(self.metric_names)}
                category = self.categorize_metrics(metrics)
                onehot = self._category_onehot(category)
                
                obs = np.concatenate([state_arr, onehot]).astype(np.float32)
                info = {"persona": int(self.persona), "category": category, "from_feedback": True}
                return obs, info
        
        # Fallback to normal reset
        return super().reset(seed=seed)
    
    def step(self, action):
        """Step function with feedback-aware rewards"""
        obs, reward, terminated, truncated, info = super().step(action)
        
        # Enhance reward based on feedback patterns
        if self.feedback_data:
            # Analyze feedback to adjust reward
            similar_actions = [
                f for f in self.feedback_data 
                if f.get('action_idx') == int(action)
            ]
            
            if similar_actions:
                avg_reward = np.mean([f.get('reward', 0.0) for f in similar_actions])
                # Blend simulated reward with real feedback
                reward = 0.7 * reward + 0.3 * avg_reward
        
        return obs, reward, terminated, truncated, info


# -----------------------------
# Train individual user's model
# -----------------------------
def train_user_model(
    user_id, 
    feedback_data, 
    base_model_path, 
    model_dir="Reinforcement_model/models/users", 
    total_timesteps=5000
):
    """
    Fine-tune PPO model specifically for an individual user's feedback.
    
    Args:
        user_id: Unique identifier for the user
        feedback_data: List of feedback documents from MongoDB
        base_model_path: Path to the base/global PPO model
        model_dir: Directory to save user-specific models
        total_timesteps: Number of training timesteps
    
    Returns:
        str: Path to the saved user model
    """
    os.makedirs(model_dir, exist_ok=True)
    
    print(f"🎯 Training personalized model for user: {user_id}")
    print(f"📊 Feedback samples: {len(feedback_data)}")
    
    # Convert MongoDB documents to simple dicts (remove _id)
    clean_feedback = []
    for fb in feedback_data:
        fb_dict = dict(fb)
        fb_dict.pop('_id', None)  # Remove MongoDB ObjectId
        clean_feedback.append(fb_dict)
    
    # Create user-specific environment with their feedback
    env = DummyVecEnv([lambda: FeedbackBasedEnv(feedback_data=clean_feedback)])
    
    # Load base PPO model or create new if missing
    if os.path.exists(base_model_path):
        print(f"📥 Loading base model from {base_model_path}")
        model = PPO.load(base_model_path, env=env)
    else:
        print(f"⚠️ Base model not found, creating new model")
        model = PPO(
            "MlpPolicy", 
            env, 
            verbose=1,
            learning_rate=3e-4,
            n_steps=2048,
            batch_size=64,
            n_epochs=10,
            gamma=0.99,
            gae_lambda=0.95,
            clip_range=0.2,
        )
    
    # Fine-tune with user data
    print(f"🚀 Fine-tuning for {total_timesteps} timesteps...")
    model.learn(total_timesteps=total_timesteps)
    
    # Save personalized model
    user_model_path = os.path.join(model_dir, f"ppo_user_{user_id}.zip")
    model.save(user_model_path)
    print(f"✅ User model saved to: {user_model_path}")
    
    return user_model_path


# -----------------------------
# Train global model on all feedback
# -----------------------------
def train_global_model(
    feedback_data, 
    model_path="Reinforcement_model/models/ppo_neuro_final.zip", 
    total_timesteps=20000
):
    """
    Train or retrain the global PPO model using all user feedback.
    
    Args:
        feedback_data: List of all feedback documents from MongoDB
        model_path: Path to save the global model
        total_timesteps: Number of training timesteps
    
    Returns:
        str: Path to the saved global model
    """
    print(f"🌍 Training global model with {len(feedback_data)} feedback samples")
    
    # Convert MongoDB documents to simple dicts
    clean_feedback = []
    for fb in feedback_data:
        fb_dict = dict(fb)
        fb_dict.pop('_id', None)
        clean_feedback.append(fb_dict)
    
    # Create environment with all feedback
    env = DummyVecEnv([lambda: FeedbackBasedEnv(feedback_data=clean_feedback)])
    
    # Check if model exists to continue training or start fresh
    if os.path.exists(model_path):
        print(f"📥 Loading existing global model from {model_path}")
        model = PPO.load(model_path, env=env)
    else:
        print(f"🆕 Creating new global model")
        model = PPO(
            "MlpPolicy", 
            env, 
            verbose=1,
            learning_rate=3e-4,
            n_steps=2048,
            batch_size=64,
            n_epochs=10,
            gamma=0.99,
            gae_lambda=0.95,
            clip_range=0.2,
        )
    
    # Train the model
    print(f"🚀 Training for {total_timesteps} timesteps...")
    model.learn(total_timesteps=total_timesteps)
    
    # Save the model
    os.makedirs(os.path.dirname(model_path), exist_ok=True)
    model.save(model_path)
    print(f"✅ Global model saved to: {model_path}")
    
    return model_path


# -----------------------------
# Evaluate model performance
# -----------------------------
def evaluate_model(model_path, n_eval_episodes=10):
    """
    Evaluate a trained model's performance
    
    Args:
        model_path: Path to the model to evaluate
        n_eval_episodes: Number of episodes to run
    
    Returns:
        dict: Evaluation metrics
    """
    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model not found at {model_path}")
    
    print(f"📊 Evaluating model: {model_path}")
    
    # Load model
    model = PPO.load(model_path)
    
    # Create evaluation environment
    env = DummyVecEnv([lambda: NeuroAdaptEnv()])
    
    # Run evaluation episodes
    episode_rewards = []
    episode_lengths = []
    
    for episode in range(n_eval_episodes):
        obs, _ = env.reset()
        done = False
        episode_reward = 0
        episode_length = 0
        
        while not done:
            action, _ = model.predict(obs, deterministic=True)
            obs, reward, terminated, truncated, info = env.step(action)
            done = terminated[0] or truncated[0]
            episode_reward += reward[0]
            episode_length += 1
        
        episode_rewards.append(episode_reward)
        episode_lengths.append(episode_length)
    
    results = {
        "mean_reward": float(np.mean(episode_rewards)),
        "std_reward": float(np.std(episode_rewards)),
        "mean_length": float(np.mean(episode_lengths)),
        "min_reward": float(np.min(episode_rewards)),
        "max_reward": float(np.max(episode_rewards))
    }
    
    print(f"📈 Evaluation Results:")
    print(f"   Mean Reward: {results['mean_reward']:.2f} ± {results['std_reward']:.2f}")
    print(f"   Mean Length: {results['mean_length']:.2f}")
    
    return results


# -----------------------------
# Batch training for multiple users
# -----------------------------
def batch_train_users(user_feedback_dict, base_model_path, total_timesteps=5000):
    """
    Train personalized models for multiple users
    
    Args:
        user_feedback_dict: Dict mapping user_id to their feedback data
        base_model_path: Path to base model
        total_timesteps: Timesteps per user
    
    Returns:
        dict: Mapping of user_id to model path
    """
    results = {}
    
    for user_id, feedback_data in user_feedback_dict.items():
        try:
            model_path = train_user_model(
                user_id=user_id,
                feedback_data=feedback_data,
                base_model_path=base_model_path,
                total_timesteps=total_timesteps
            )
            results[user_id] = model_path
            print(f"✅ Completed training for user: {user_id}")
        except Exception as e:
            print(f"❌ Failed to train for user {user_id}: {e}")
            results[user_id] = None
    
    return results