import asyncio
import os
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pathlib import Path

async def check_users():
    load_dotenv(Path("app/backend/.env"))
    mongo_url = os.environ["MONGO_URL"]
    db_name = os.environ["DB_NAME"]
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    
    users = await db.users.find().to_list(100)
    print(f"Total users: {len(users)}")
    for u in users:
        print(f"User: {u['email']}, Name: {u['name']}")

if __name__ == "__main__":
    asyncio.run(check_users())
