import numpy as np
from pymongo import MongoClient
from datetime import datetime

# ------------------------------------------------------------
# Actions
# ------------------------------------------------------------
ACTIONS = [
    "no_change",
    "simplify_ui",
    "add_hint",
    "break_into_steps",
    "activate_focus_mode",
    "show_chatbot_help",
    "enable_sensory_friendly_mode"
]

# ------------------------------------------------------------
# Reward Function
# ------------------------------------------------------------
def compute_reward(metrics, baseline=None, prev_metrics=None):
    reward = 0.0
    baseline = baseline or {}
    prev_metrics = prev_metrics or {}
    hesitation_std = metrics.get("hesitation_std", 0.3)
    base_std = baseline.get("hesitation_std", 0.4)
    if hesitation_std < base_std * 0.8:
        reward += 2.0
    elif hesitation_std > base_std * 1.3:
        reward -= 2.0
    task_time = metrics.get("task_time", 60)
    prev_time = prev_metrics.get("task_time", 75)
    if task_time < prev_time:
        reward += 1.5
    else:
        reward -= 0.5
    errors = metrics.get("error_count", 0)
    if errors == 0:
        reward += 1.0
    elif errors <= 2:
        reward += 0.2
    else:
        reward -= 1.0 * (errors - 2)
    repeats = metrics.get("repeats", 0)
    if repeats > 2:
        reward -= (repeats - 2) * 0.5
    prev_cat = prev_metrics.get("category", None)
    curr_cat = metrics.get("category", None)
    if prev_cat == "low" and curr_cat == "medium":
        reward += 2.0
    elif prev_cat == "medium" and curr_cat == "strong":
        reward += 3.0
    elif prev_cat == "low" and curr_cat == "strong":
        reward += 4.0
    if metrics.get("abandoned", False):
        reward -= 5.0
    feedback = metrics.get("feedback_score", 3)
    if feedback >= 4:
        reward += 2.0
    elif feedback <= 2:
        reward -= 1.0
    return float(np.clip(reward, -10.0, 10.0))

# ------------------------------------------------------------
# LinUCB Arm
# ------------------------------------------------------------
class LinUCBArm:
    def __init__(self, n_features, alpha=1.0):
        self.alpha = alpha
        self.A = np.identity(n_features)
        self.b = np.zeros((n_features, 1))

    def predict(self, context):
        A_inv = np.linalg.inv(self.A)
        theta = A_inv @ self.b
        predicted_reward = theta.T @ context
        exploration_bonus = self.alpha * np.sqrt(context.T @ A_inv @ context)
        return predicted_reward + exploration_bonus

    def update(self, context, reward):
        self.A += context @ context.T
        self.b += context * reward

# ------------------------------------------------------------
# Contextual Bandit Manager with DB logging
# ------------------------------------------------------------
class ContextualBanditManager:
    def __init__(self, n_features, alpha=1.0, mongo_uri="mongodb://localhost:27017"):
        n_actions = len(ACTIONS)
        self.arms = [LinUCBArm(n_features, alpha) for _ in range(n_actions)]
        self.user_baselines = {}
        self.user_prev_metrics = {}

        # MongoDB setup
        self.client = MongoClient(mongo_uri)
        self.db = self.client["neuroadapt"]
        self.updates_col = self.db["bandit_updates"]

    def select_action(self, context):
        context = context.reshape(-1, 1)
        scores = [arm.predict(context) for arm in self.arms]
        action_idx = np.argmax(scores)
        return action_idx, ACTIONS[action_idx]

    def update_user(self, user_id, action_idx, context, metrics, reward: float):
        context = context.reshape(-1, 1)
        self.arms[action_idx].update(context, reward)

        baseline = self.user_baselines.get(user_id)
        self.user_prev_metrics[user_id] = metrics
        if baseline is None:
            self.user_baselines[user_id] = {"hesitation_std": metrics.get("hesitation_std", 0.4)}

        # Store update in MongoDB
        self.updates_col.insert_one({
            "user_id": user_id,
            "timestamp": datetime.utcnow(),
            "action_idx": int(action_idx),
            "action_name": ACTIONS[action_idx],
            "context": context.flatten().tolist(),
            "metrics": metrics,
            "reward": reward
        })
