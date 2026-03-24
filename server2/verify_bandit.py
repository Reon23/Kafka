import requests
import json
import time

# --- Configuration ---
API_URL = "http://127.0.0.1:8000/predict"
USER_ID = "verification_user_001"
N_TRAINING_STEPS = 10 # How many times we'll reward a good action

# --- Define Two Different User Contexts ---

# Context for a user who is new and making mistakes
STRUGGLING_USER_CONTEXT = [
    1.0,  # is_new_user = True
    0.9,  # task_complexity = High
    0.8,  # error_rate = High
    0.9,  # hesitation_time = High
    # (fill with plausible data for the other 12 features)
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5
]

# Context for a confident, experienced user
CONFIDENT_USER_CONTEXT = [
    0.0,  # is_new_user = False
    0.2,  # task_complexity = Low
    0.1,  # error_rate = Low
    0.1,  # hesitation_time = Low
    # (fill with plausible data for the other 12 features)
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5
]

def make_prediction(user_id, context, metrics=None):
    """Helper function to call the API."""
    payload = {
        "user_id": user_id,
        "state": context,
        "metrics": metrics,
        "mode": "bandit"
    }
    try:
        response = requests.post(API_URL, data=json.dumps(payload))
        response.raise_for_status()
        return response.json()
    except requests.exceptions.RequestException as e:
        print(f"❌ API Error: {e}")
        return None

def verify_learning():
    """Runs the full verification test."""
    print("--- 🧠 Bandit Verification Script ---")
    
    # 1. Get the INITIAL action for a struggling user before any training
    print(f"\n[Step 1] Checking initial action for a struggling user...")
    initial_response = make_prediction(USER_ID, STRUGGLING_USER_CONTEXT)
    if not initial_response:
        return
        
    initial_action = initial_response.get("action_name")
    print(f"➡️ Initial action chosen: '{initial_action}'")

    # 2. Train the bandit by repeatedly rewarding it for its choices in this context
    print(f"\n[Step 2] Simulating {N_TRAINING_STEPS} learning steps...")
    
    last_rewarded_action = None
    for i in range(N_TRAINING_STEPS):
        # These metrics will generate a HIGH POSITIVE reward
        high_reward_metrics = {"feedback_score": 5, "error_rate": 0, "abandonment_rate": 0}
        
        response = make_prediction(USER_ID, STRUGGLING_USER_CONTEXT, high_reward_metrics)
        if response:
            last_rewarded_action = response.get("action_name")
            print(f"  - Step {i+1}/{N_TRAINING_STEPS}: Rewarded action '{last_rewarded_action}' with reward {response.get('reward')}")
            time.sleep(0.1) # Small delay
    
    print("✅ Training simulation complete.")

    # 3. Get the FINAL action for the same user after training
    print("\n[Step 3] Checking final action for a struggling user...")
    final_response = make_prediction(USER_ID, STRUGGLING_USER_CONTEXT)
    if not final_response:
        return
        
    final_action = final_response.get("action_name")
    print(f"➡️ Final action chosen: '{final_action}'")

    # 4. Verification
    print("\n[Step 4] Verifying results...")
    if final_action == last_rewarded_action:
        print(f"\n✅ SUCCESS! The bandit learned to consistently choose '{final_action}' for the struggling user.")
    else:
        print(f"\n⚠️ FAILED! The bandit did not converge. It chose '{final_action}' after being rewarded for '{last_rewarded_action}'.")

    # 5. Sanity Check: Ensure it still gives a different action for a confident user
    print("\n[Step 5] Sanity checking with a confident user context...")
    confident_response = make_prediction(USER_ID, CONFIDENT_USER_CONTEXT)
    if confident_response:
        confident_action = confident_response.get("action_name")
        print(f"➡️ Action for confident user: '{confident_action}'")
        if confident_action != final_action:
            print("✅ SUCCESS! The model gives a different, appropriate action for a different context.")
        else:
            print("⚠️ NOTE: The model gave the same action for different contexts.")

if __name__ == "__main__":
    verify_learning()