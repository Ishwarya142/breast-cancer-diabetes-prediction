import asyncio
import os
import bcrypt
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pathlib import Path

async def reset_password():
    load_dotenv(Path("app/backend/.env"))
    mongo_url = os.environ["MONGO_URL"]
    db_name = os.environ["DB_NAME"]
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    
    email = "ishwaryak.cse2024@citchennai.net"
    new_password = "password123"
    password_hash = bcrypt.hashpw(new_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    
    result = await db.users.update_one(
        {"email": email},
        {"$set": {"password_hash": password_hash}}
    )
    
    if result.matched_count > 0:
        print(f"Password reset for {email}")
    else:
        # If user doesn't exist, create it
        user_id = "test-user-id"
        now = "2026-05-04T00:00:00Z"
        doc = {
            "id": user_id, "email": email,
            "name": "Ishwarya", "role": "doctor",
            "password_hash": password_hash, "created_at": now,
        }
        await db.users.insert_one(doc)
        print(f"Created new user {email} with password123")

if __name__ == "__main__":
    asyncio.run(reset_password())
