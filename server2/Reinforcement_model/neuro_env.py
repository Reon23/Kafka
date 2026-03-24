# Reinforcement_model/neuro_env.py - FIXED FOR 13D STATE
import gymnasium as gym
from gymnasium import spaces
import numpy as np
from typing import Optional, List, Dict


# --- Thresholds for metrics (normalized 0..1 scale)
THRESHOLDS = {
    "t_interaction": {"strong": 0.2, "medium": 0.5},
    "t_hesitation": {"strong": 0.2, "medium": 0.5},
    "t_completion": {"strong": 0.3, "medium": 0.6},
    "actions_count": {"strong": 0.1, "medium": 0.4},
    "abandonment_rate": {"strong": 0.2, "medium": 0.4},
    "error_rate": {"strong": 0.1, "medium": 0.3},
    "repeats": {"strong": 0.1, "medium": 0.3},
    "feedback_score": {"strong": 0.8, "medium": 0.5},
    "search_time": {"strong": 0.2, "medium": 0.5},
    "ui_clicks": {"strong": 0.2, "medium": 0.5},
    "task_switch_rate": {"strong": 0.2, "medium": 0.5},
    "task_progress_rate": {"strong": 0.8, "medium": 0.5},
    "sensory_response": {"strong": 0.2, "medium": 0.5}
}


ACTION_NAMES = {
    0: "no_change",
    1: "simplify_ui",
    2: "add_hints",
    3: "break_into_steps",
    4: "enable_focus_mode",
    5: "offer_chatbot_help",
    6: "sensory_friendly_mode"
}


class NeuroAdaptEnv(gym.Env):
    """
    FIXED: Observation space is now 13D (metrics only)
    Category is computed internally for rewards, not included in observation
    """
    metadata = {"render_modes": ["human"]}

    def __init__(self, max_steps=8, random_seed: Optional[int] = None,
                 user_data: Optional[List[Dict]] = None):
        super().__init__()
        self.metric_names = [
            "t_interaction", "t_hesitation", "t_completion", "actions_count",
            "abandonment_rate", "error_rate", "repeats", "feedback_score",
            "search_time", "ui_clicks", "task_switch_rate", "task_progress_rate",
            "sensory_response"
        ]
        self.metric_dim = len(self.metric_names)  # 13
        self.action_n = len(ACTION_NAMES)  # 7

        # FIXED: Observation is ONLY the 13 metrics
        self.observation_space = spaces.Box(
            low=0.0, high=1.0, shape=(self.metric_dim,), dtype=np.float32
        )
        self.action_space = spaces.Discrete(self.action_n)

        self.max_steps = max_steps
        self.step_count = 0
        self.prev_category = "medium"
        self.user_data = user_data
        self.user_data_idx = 0

        if random_seed is not None:
            np.random.seed(random_seed)

    def categorize_metrics(self, metrics: dict) -> str:
        """Compute category from metrics (for reward calculation)"""
        scores = {"strong": 0, "medium": 0, "low": 0}
        for name, val in metrics.items():
            higher_better = name in ("feedback_score", "task_progress_rate")
            thr = THRESHOLDS.get(name, None)
            if thr is None:
                scores["medium"] += 1
                continue
            if higher_better:
                if val >= thr["strong"]:
                    scores["strong"] += 1
                elif val >= thr["medium"]:
                    scores["medium"] += 1
                else:
                    scores["low"] += 1
            else:
                if val <= thr["strong"]:
                    scores["strong"] += 1
                elif val <= thr["medium"]:
                    scores["medium"] += 1
                else:
                    scores["low"] += 1
        category = max(scores.items(), key=lambda x: x[1])[0]
        return category

    def compute_reward_from_category(self, category: str, prev_category: str, metrics: dict) -> float:
        """Compute reward based on category and metrics"""
        base_map = {"strong": 5.0, "medium": 2.0, "low": -3.0}
        reward = base_map.get(category, 0.0)

        # Bonus for improvement
        if prev_category == "low" and category == "medium":
            reward += 2.0
        elif prev_category == "medium" and category == "strong":
            reward += 3.0
        elif prev_category == "low" and category == "strong":
            reward += 4.0

        # Penalties for bad metrics
        if metrics.get("abandonment_rate", 0.0) > THRESHOLDS["abandonment_rate"]["medium"]:
            reward -= 1.0
        if metrics.get("sensory_response", 0.0) > THRESHOLDS["sensory_response"]["medium"]:
            reward -= 1.5

        return float(np.clip(reward, -8.0, 8.0))

    def _sample_metrics_from_persona(self, persona: int) -> dict:
        """Sample synthetic metrics from persona"""
        base = np.random.beta(2, 5, size=self.metric_dim)
        if persona == 0:  # Low ability
            base += np.array([0.4, 0.35, 0.25, 0.3, 0.1, 0.25, 0.25, 0.1, 0.2, 0.15, 0.25, -0.15, 0.2])
        elif persona == 1:  # Medium ability
            base += np.array([0.2, 0.2, 0.15, 0.15, 0.15, 0.15, 0.1, -0.05, 0.1, 0.05, 0.2, -0.05, 0.25])
        else:  # High ability
            base += np.array([-0.05, -0.05, -0.1, -0.1, -0.05, -0.05, -0.05, 0.05, -0.05, -0.05, -0.05, 0.05, -0.05])
        base = np.clip(base, 0.0, 1.0)
        metrics = {name: float(base[i]) for i, name in enumerate(self.metric_names)}
        return metrics

    def _get_metrics_from_user_data(self) -> dict:
        """Get metrics from real user data if available"""
        if self.user_data and self.user_data_idx < len(self.user_data):
            entry = self.user_data[self.user_data_idx]
            self.user_data_idx += 1

            state = entry.get("state", [])
            if len(state) >= 13:
                metrics = {name: float(state[i]) for i, name in enumerate(self.metric_names)}
                return metrics

        # Fallback to synthetic data
        return self._sample_metrics_from_persona(np.random.choice([0, 1, 2]))

    def reset(self, *, seed=None, options=None):
        """Reset environment - RETURNS 13D OBSERVATION"""
        super().reset(seed=seed)
        self.step_count = 0
        self.prev_category = "medium"
        self.user_data_idx = 0

        # Get initial metrics
        if self.user_data:
            metrics = self._get_metrics_from_user_data()
        else:
            self.persona = np.random.choice([0, 1, 2], p=[0.4, 0.35, 0.25])
            metrics = self._sample_metrics_from_persona(self.persona)

        category = self.categorize_metrics(metrics)

        # FIXED: Return only 13D metric vector
        obs = np.array([metrics[n] for n in self.metric_names], dtype=np.float32)
        info = {"category": category}

        if hasattr(self, 'persona'):
            info["persona"] = int(self.persona)

        return obs, info

    def step(self, action):
        """Take action - RETURNS 13D OBSERVATION"""
        if isinstance(action, np.ndarray):
            action = int(action.item())
        else:
            action = int(action)

        self.step_count += 1
        terminated = self.step_count >= self.max_steps
        truncated = False

        # Get current metrics
        if self.user_data:
            curr_metrics = self._get_metrics_from_user_data()
        else:
            curr_metrics = self._sample_metrics_from_persona(self.persona)

        effect = np.zeros(self.metric_dim)

        # Action effects on metrics
        if action == 1:  # simplify_ui
            effect += np.array([-0.12, -0.15, -0.08, -0.12, 0.0, -0.08, -0.1, 0.02, -0.05, -0.05, -0.05, 0.05, -0.08])
        elif action == 2:  # add_hints
            effect += np.array([-0.05, -0.06, -0.04, -0.08, 0.0, -0.12, -0.15, 0.02, 0.0, 0.0, -0.03, 0.02, -0.05])
        elif action == 3:  # break_into_steps
            effect += np.array([-0.08, -0.1, -0.12, -0.2, 0.0, -0.06, -0.12, 0.05, -0.03, -0.03, -0.05, 0.15, -0.04])
        elif action == 4:  # enable_focus_mode
            effect += np.array([-0.05, -0.08, -0.02, -0.05, 0.0, -0.04, -0.06, 0.01, -0.02, -0.01, -0.15, 0.05, -0.02])
        elif action == 5:  # offer_chatbot_help
            effect += np.array([-0.03, -0.04, -0.03, -0.05, 0.0, -0.1, -0.08, 0.08, -0.01, -0.01, -0.02, 0.03, -0.03])
        elif action == 6:  # sensory_friendly_mode
            effect += np.array([-0.1, -0.08, -0.05, -0.03, 0.0, -0.05, -0.05, 0.02, -0.08, -0.02, -0.04, 0.04, -0.25])

        next_arr = np.array([curr_metrics[n] for n in self.metric_names]) + effect + np.random.normal(0.0, 0.03, size=self.metric_dim)
        next_arr = np.clip(next_arr, 0.0, 1.0)
        next_metrics = {name: float(next_arr[i]) for i, name in enumerate(self.metric_names)}

        new_category = self.categorize_metrics(next_metrics)
        reward = self.compute_reward_from_category(new_category, self.prev_category, next_metrics)
        self.prev_category = new_category

        # FIXED: Return only 13D metric vector
        obs = next_arr.astype(np.float32)
        info = {
            "category": new_category,
            "metrics": next_metrics,
            "action_name": ACTION_NAMES.get(action, "unknown")
        }

        if hasattr(self, 'persona'):
            info["persona"] = int(self.persona)

        return obs, float(reward), terminated, truncated, info

    def render(self):
        pass

    def close(self):
        pass
