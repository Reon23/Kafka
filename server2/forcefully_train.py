from pymongo import MongoClient
from datetime import datetime

# MongoDB connection
MONGO_URI = "mongodb+srv://prajwal:prajwal@cluster0.2w26uyc.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0"
client = MongoClient(MONGO_URI)
db = client["neuroadapt"]
feedback_col = db["feedback"]

USER_ID = "17"

print(f"🚀 Creating 10 interactions directly in MongoDB for user {USER_ID}")
print("-" * 50)

# Create 10 fake interactions
actions = ["SendMoney", "Balance", "History", "SendMoney", "Balance",
           "History", "SendMoney", "Balance", "History", "SendMoney"]

for i, action in enumerate(actions):
    doc = {
        "user_id": USER_ID,
        "timestamp": datetime.utcnow(),
        "state": [0.1 * (i + 1)] + [0.0] * 12,  # 13D state as list
        "action_idx": i % 7,
        "action_name": action,
        "reward": 1.0 if i % 2 == 0 else 0.5,
        "metrics": {"task_completed": True if i % 2 == 0 else False}
    }
    
    result = feedback_col.insert_one(doc)
    print(f"   ✅ {i+1}/10: {action} (reward: {doc['reward']})")

print(f"\n✅ Created 10 interactions in MongoDB!")
print(f"Now trigger training:")
print(f"  curl -X POST http://10.72.3.229:8000/admin/force_train/{USER_ID}")

client.close()
