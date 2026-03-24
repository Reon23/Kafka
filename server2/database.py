# db.py
from pymongo import MongoClient, errors
import os
from datetime import datetime

MONGO_URI = os.environ.get("MONGO_URI", "mongodb+srv://prajwal:prajwal@cluster0.2w26uyc.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0")
client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
db = client["neuroadapt"]
predictions_col = db["predictions"]
feedback_col = db["feedback"]

def safe_insert(collection, doc):
    try:
        doc["_created_at"] = datetime.utcnow()
        res = collection.insert_one(doc)
        return str(res.inserted_id)
    except errors.PyMongoError as e:
        # fallback logging to disk if DB is unavailable
        with open("data/fallback_log.jsonl", "a", encoding="utf-8") as f:
            import json
            f.write(json.dumps({"collection": collection.name, "doc": doc, "error": str(e), "timestamp": datetime.utcnow().isoformat()}) + "\n")
        return None

def ping():
    try:
        client.admin.command("ping")
        return True
    except Exception:
        return False



