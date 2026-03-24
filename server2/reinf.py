from pymongo import MongoClient
from datetime import datetime
import requests
import time
import numpy as np
from stable_baselines3 import PPO
import os
import torch

# Configuration
MONGO_URI = "mongodb+srv://prajwal:prajwal@cluster0.2w26uyc.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0"
RL_SERVER = "http://10.72.3.229:8000"
USER_ID = "17"

print("=" * 80)
print("🚀 COMPLETE TRAINING AND INSPECTION SCRIPT")
print("=" * 80)

# ============================================================================
# STEP 1: Create Training Data
# ============================================================================
print("\n📊 STEP 1: Creating training data in MongoDB...")
print("-" * 80)

client = MongoClient(MONGO_URI)
db = client["neuroadapt"]
feedback_col = db["feedback"]

# Clear old data
deleted = feedback_col.delete_many({"user_id": USER_ID})
print(f"🗑️  Deleted {deleted.deleted_count} old interactions")

# Create 10 interactions with varying states
actions = ["SendMoney", "Balance", "History", "SendMoney", "Balance",
           "History", "SendMoney", "Balance", "History", "SendMoney"]

for i, action in enumerate(actions):
    # Create varying state vector (13D)
    state = [
        0.1 * (i + 1),  # t_interaction (increasing)
        0.05 * i,       # t_hesitation
        0.08 * i,       # t_completion
        0.02 * i,       # actions_count
        0.0,            # abandonment_rate
        0.03 * (i % 3), # error_rate
        0.02 * (i % 2), # repeats
        0.8 - 0.05 * i, # feedback_score (decreasing)
        0.04 * i,       # search_time
        0.03 * i,       # ui_clicks
        0.02 * (i % 4), # task_switch_rate
        0.9 - 0.04 * i, # task_progress_rate (decreasing)
        0.05 * (i % 3)  # sensory_response
    ]
    
    doc = {
        "user_id": USER_ID,
        "timestamp": datetime.utcnow(),
        "state": state,
        "action_idx": i % 7,
        "action_name": action,
        "reward": 1.0 if i % 2 == 0 else 0.5,
        "metrics": {"task_completed": True if i % 2 == 0 else False}
    }
    
    feedback_col.insert_one(doc)
    print(f"   ✅ {i+1}/10: {action:<12} | reward: {doc['reward']} | state[0]: {state[0]:.2f}")

client.close()
print(f"\n✅ Created 10 interactions for user {USER_ID}")

# ============================================================================
# STEP 2: Trigger Training
# ============================================================================
print("\n" + "=" * 80)
print("🎓 STEP 2: Triggering model training...")
print("-" * 80)

try:
    response = requests.post(f"{RL_SERVER}/admin/force_train/{USER_ID}", timeout=120)
    
    if response.status_code == 200:
        result = response.json()
        print("✅ Training completed successfully!")
        print(f"   User: {result.get('user_id')}")
        print(f"   Interactions: {result.get('interactions')}")
        print(f"   Average reward: {result.get('avg_reward', 0):.3f}")
    else:
        print(f"❌ Training failed: {response.status_code}")
        print(f"   Response: {response.text}")
        exit(1)
except Exception as e:
    print(f"❌ Error: {e}")
    exit(1)

# Wait a moment for file to be written
time.sleep(2)

# ============================================================================
# STEP 3: Load and Inspect Trained Model
# ============================================================================
print("\n" + "=" * 80)
print("🔍 STEP 3: Loading and inspecting trained model...")
print("-" * 80)

model_path = f"Reinforcement_model/models/users/ppo_user_{USER_ID}"

if not os.path.exists(f"{model_path}.zip"):
    print(f"❌ Model file not found: {model_path}.zip")
    exit(1)

# Load the trained model
print(f"📥 Loading model from: {model_path}.zip")
model = PPO.load(model_path)

file_size = os.path.getsize(f"{model_path}.zip") / 1024
print(f"✅ Model loaded successfully!")
print(f"   File size: {file_size:.2f} KB")

# ============================================================================
# STEP 4: Test Model with Different States
# ============================================================================
print("\n" + "=" * 80)
print("🧪 STEP 4: Testing model predictions...")
print("-" * 80)

ACTION_NAMES = [
    "no_change",
    "simplify_ui",
    "add_hints",
    "break_into_steps",
    "enable_focus_mode",
    "offer_chatbot_help",
    "sensory_friendly_mode"
]

test_states = [
    {
        "name": "Low Difficulty (Strong User)",
        "state": [0.1, 0.05, 0.1, 0.05, 0.0, 0.02, 0.01, 0.9, 0.05, 0.03, 0.02, 0.95, 0.05]
    },
    {
        "name": "Medium Difficulty",
        "state": [0.4, 0.3, 0.4, 0.3, 0.1, 0.2, 0.15, 0.6, 0.2, 0.15, 0.25, 0.6, 0.2]
    },
    {
        "name": "High Difficulty (Weak User)",
        "state": [0.8, 0.7, 0.8, 0.6, 0.4, 0.5, 0.4, 0.3, 0.5, 0.4, 0.5, 0.3, 0.6]
    },
    {
        "name": "High Sensory Overload",
        "state": [0.5, 0.4, 0.5, 0.3, 0.2, 0.3, 0.2, 0.5, 0.3, 0.2, 0.3, 0.5, 0.9]
    },
]

print("\nTest predictions:")
print(f"{'State':<30} | {'Action':<25} | {'Confidence':<12}")
print("-" * 70)

for test in test_states:
    state = np.array(test["state"], dtype=np.float32)
    
    # Get prediction (deterministic)
    action, _states = model.predict(state, deterministic=True)
    action_idx = int(action)
    action_name = ACTION_NAMES[action_idx]
    
    # ✅ FIXED: Get action probabilities correctly
    obs_tensor = torch.tensor(state.reshape(1, -1), dtype=torch.float32)
    with torch.no_grad():
        # Get action distribution from policy
        distribution = model.policy.get_distribution(obs_tensor)
        probs = distribution.distribution.probs.cpu().numpy()[0]
        confidence = probs[action_idx]
    
    print(f"{test['name']:<30} | {action_name:<25} | {confidence:.4f}")

## ============================================================================
# STEP 5: Analyze Model Architecture
# ============================================================================
print("\n" + "=" * 80)
print("🏗️ STEP 5: Model architecture analysis...")
print("-" * 80)

print(f"\n📐 Network Architecture:")
print(f"   Input dimension: {model.policy.observation_space.shape[0]}")
print(f"   Action space: {model.policy.action_space.n}")

# Print policy network structure
print(f"\n🧠 Policy Network Layers:")
total_params = 0
for name, param in model.policy.named_parameters():
    param_count = param.numel()
    total_params += param_count
    shape_str = str(list(param.shape))  # ✅ Convert to string first
    print(f"   {name:<40} | Shape: {shape_str:<20} | Params: {param_count:,}")

print(f"\n   Total parameters: {total_params:,}")


# ============================================================================
# STEP 6: Get Action Distribution for Sample State
# ============================================================================
print("\n" + "=" * 80)
print("📊 STEP 6: Action probability distribution...")
print("-" * 80)

# Use a medium difficulty state
sample_state = np.array([0.4, 0.3, 0.4, 0.3, 0.1, 0.2, 0.15, 0.6, 0.2, 0.15, 0.25, 0.6, 0.2], dtype=np.float32)

obs_tensor = torch.tensor(sample_state.reshape(1, -1), dtype=torch.float32)
with torch.no_grad():
    distribution = model.policy.get_distribution(obs_tensor)
    probs = distribution.distribution.probs.cpu().numpy()[0]

print(f"\nFor sample state (medium difficulty):")
print(f"State: {sample_state[:5]}... (truncated)\n")
print(f"{'Action':<30} | {'Probability':<12} | {'Bar'}")
print("-" * 60)

for i, (action_name, prob) in enumerate(zip(ACTION_NAMES, probs)):
    bar = "█" * int(prob * 50)
    print(f"{action_name:<30} | {prob:.4f}      | {bar}")

# Highlight the chosen action
chosen_action_idx = np.argmax(probs)
print(f"\n➡️  Model would choose: {ACTION_NAMES[chosen_action_idx]} (prob: {probs[chosen_action_idx]:.4f})")

# ============================================================================
# STEP 7: Test with All Training States
# ============================================================================
print("\n" + "=" * 80)
print("🔄 STEP 7: Testing on original training data...")
print("-" * 80)

client = MongoClient(MONGO_URI)
db = client["neuroadapt"]
feedback_col = db["feedback"]

training_data = list(feedback_col.find({"user_id": USER_ID}).sort("timestamp", 1))

print(f"\n{'Original Action':<20} | {'Predicted Action':<20} | {'Match':<6}")
print("-" * 50)

matches = 0
for i, fb in enumerate(training_data[:10]):  # Test first 10
    state = np.array(fb["state"], dtype=np.float32)
    original_action = fb["action_name"]
    
    predicted_action, _ = model.predict(state, deterministic=True)
    predicted_action_name = ACTION_NAMES[int(predicted_action)]
    
    match = "✅" if predicted_action_name == original_action else "❌"
    if predicted_action_name == original_action:
        matches += 1
    
    print(f"{original_action:<20} | {predicted_action_name:<20} | {match:<6}")

accuracy = matches / len(training_data[:10]) * 100
print(f"\nTraining accuracy: {accuracy:.1f}% ({matches}/10)")

client.close()

# ============================================================================
# Summary
# ============================================================================
print("\n" + "=" * 80)
print("✅ TRAINING AND INSPECTION COMPLETE!")
print("=" * 80)
print(f"\n📋 Summary:")
print(f"   User ID: {USER_ID}")
print(f"   Training data: 10 interactions")
print(f"   Model file: {model_path}.zip")
print(f"   Model size: {file_size:.2f} KB")
print(f"   Total parameters: {total_params:,}")
print(f"   Input dimension: 13D (state metrics)")
print(f"   Output dimension: 7 (actions)")
print(f"   Training accuracy: {accuracy:.1f}%")
print(f"\n🎉 Model is ready to use in your app!")
