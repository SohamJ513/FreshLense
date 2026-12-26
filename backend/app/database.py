# backend/app/database.py
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError, ConnectionFailure, ServerSelectionTimeoutError
from datetime import datetime, timedelta
import os
import hashlib
from typing import List, Dict, Any, Optional
from bson import ObjectId
from passlib.context import CryptContext
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# MongoDB connection - UPDATED FOR ATLAS
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
client = None
db = None

try:
    client = MongoClient(MONGO_URI)
    client.admin.command('ping')  # Test the connection
    print("✅ MongoDB connection successful!")
    db = client['freshlense']  # Note: Your DB name is 'freshlense' (from your code)

    # Collections
    users_collection = db['users']
    pages_collection = db['tracked_pages']
    versions_collection = db['page_versions']
    changes_collection = db['change_logs']
    change_logs_collection = changes_collection
    password_reset_tokens_collection = db['password_reset_tokens']
    audit_logs_collection = db['audit_logs']

    # Indexes
    def create_indexes():
        # Users indexes - SAFE VERSION (NO TTL!)
        users_collection.create_index([("email", ASCENDING)], unique=True)
        users_collection.create_index([("created_at", DESCENDING)])
        users_collection.create_index([("mfa_code_expires", ASCENDING)])
        users_collection.create_index([("is_deleted", ASCENDING)])
        users_collection.create_index([("mfa_verified_at", ASCENDING)])  # ✅ NEW: For MFA session queries
        users_collection.create_index([("mfa_session_token", ASCENDING)])  # ✅ NEW: For MFA session lookups
        users_collection.create_index([("display_name", ASCENDING)])  # ✅ NEW: For profile queries
        
        # Pages indexes
        pages_collection.create_index([("user_id", ASCENDING), ("url", ASCENDING)], unique=True)
        pages_collection.create_index([("user_id", ASCENDING), ("is_active", ASCENDING)])
        
        # ✅ ENHANCED: Versions indexes for smart versioning and AI summaries
        versions_collection.create_index([("page_id", ASCENDING), ("timestamp", DESCENDING)])
        versions_collection.create_index([("page_id", ASCENDING), ("change_significance_score", DESCENDING)])
        versions_collection.create_index([("page_id", ASCENDING), ("checksum", ASCENDING)])
        versions_collection.create_index([("page_id", ASCENDING), ("content_hash", ASCENDING)])
        versions_collection.create_index([("change_significance_score", DESCENDING)])
        
        # ✅ NEW: Indexes for AI summary queries
        versions_collection.create_index([("page_id", ASCENDING), ("ai_summary", ASCENDING)])
        versions_collection.create_index([("ai_summary.generated_at", DESCENDING)])
        
        # Changes indexes
        changes_collection.create_index([("user_id", ASCENDING), ("timestamp", DESCENDING)])
        changes_collection.create_index([("page_id", ASCENDING), ("timestamp", DESCENDING)])
        
        # Indexes for password reset tokens
        password_reset_tokens_collection.create_index([("token", ASCENDING)], unique=True)
        password_reset_tokens_collection.create_index([("user_id", ASCENDING)])
        password_reset_tokens_collection.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
        
        # Audit logs indexes
        audit_logs_collection.create_index([("timestamp", DESCENDING)])
        audit_logs_collection.create_index([("user_id", ASCENDING)])
        audit_logs_collection.create_index([("operation", ASCENDING)])
        
        print("✅ Database indexes created successfully with SMART VERSIONING and AI SUPPORT!")

    create_indexes()

except (ConnectionFailure, ServerSelectionTimeoutError) as e:
    print(f"❌ MongoDB connection failed: {e}")
    client = None
    db = None


# ---------------- Helper ----------------
def is_db_available():
    return db is not None


def doc_to_dict(doc):
    """Convert MongoDB ObjectIds -> str recursively"""
    if doc is None:
        return None
    if "_id" in doc:
        doc["_id"] = str(doc["_id"])
    for key, value in list(doc.items()):
        if isinstance(value, ObjectId):
            doc[key] = str(value)
        elif isinstance(value, dict):
            doc[key] = doc_to_dict(value)
        elif isinstance(value, list):
            doc[key] = [doc_to_dict(v) if isinstance(v, dict) else str(v) if isinstance(v, ObjectId) else v for v in value]
    return doc


# ---------------- Smart Versioning Helper Functions ----------------
def calculate_content_hash(text: str) -> str:
    """Calculate SHA256 hash of content for accurate comparison"""
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def calculate_quick_checksum(text: str) -> str:
    """Calculate MD5 checksum for very fast comparison"""
    return hashlib.md5(text.encode('utf-8')).hexdigest()


def get_content_duplicate(page_id: str, content_hash: str) -> Optional[Dict]:
    """Check if content with same hash already exists for this page"""
    if db is None:
        return None
    
    try:
        duplicate = versions_collection.find_one({
            "page_id": ObjectId(page_id),
            "content_hash": content_hash
        })
        return duplicate
    except Exception as e:
        print(f"Error checking for duplicate content: {e}")
        return None


# ---------------- User ----------------
def get_user_by_email(email: str):
    """Get user by email address - EXCLUDE DELETED USERS"""
    if db is None:
        return None
    user = users_collection.find_one({
        "email": email,
        "is_deleted": {"$ne": True}
    })
    return user


def get_user_by_id(user_id):
    """Get user by ID - EXCLUDE DELETED USERS"""
    if db is None:
        return None
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        user = users_collection.find_one({
            "_id": user_id,
            "is_deleted": {"$ne": True}
        })
        return user
    except Exception as e:
        print(f"Error getting user by ID: {e}")
        return None


def create_user(user_data: dict):
    """Create a new user with hashed password and MFA DISABLED by default"""
    if db is None:
        return None
    
    hashed_password = pwd_context.hash(user_data.get('password', ''))
    
    user_doc = {
        "email": user_data.get('email'),
        "hashed_password": hashed_password,
        "created_at": datetime.utcnow(),
        "display_name": user_data.get('display_name', None),  # ✅ NEW: display name field
        "notification_preferences": {
            "email_alerts": True,
            "frequency": "immediately",
            "default_check_interval": 1440  # ✅ NEW: default check interval for new pages
        },
        "is_deleted": False,
        "deleted_at": None,
        "deleted_by": None,
        # ✅ MFA disabled by default - MFA will be required during login
        "mfa_enabled": user_data.get('mfa_enabled', False),
        "mfa_email": user_data.get('mfa_email', user_data.get('email')),
        "mfa_code": None,
        "mfa_code_expires": None,
        "mfa_setup_completed": user_data.get('mfa_setup_completed', False),
        # ✅ NEW: MFA session tracking for "Remember Me" feature
        "mfa_verified_at": user_data.get('mfa_verified_at', None),
        "mfa_session_token": user_data.get('mfa_session_token', None),
        "updated_at": datetime.utcnow()
    }
    
    try:
        result = users_collection.insert_one(user_doc)
        user_doc["_id"] = result.inserted_id
        return user_doc
    except DuplicateKeyError:
        print(f"User with email {user_data.get('email')} already exists")
        return None
    except Exception as e:
        print(f"Error creating user: {e}")
        return None


def soft_delete_user(user_id: str, deleted_by: str = "system", reason: str = "") -> bool:
    """Soft delete a user (mark as deleted instead of removing)"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {"_id": user_id, "is_deleted": {"$ne": True}},
            {
                "$set": {
                    "is_deleted": True,
                    "deleted_at": datetime.utcnow(),
                    "deleted_by": deleted_by,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        
        if result.modified_count > 0:
            log_audit_event(
                operation="USER_SOFT_DELETED",
                user_id=str(user_id),
                performed_by=deleted_by,
                details=f"Soft deleted user: {reason}"
            )
            print(f"✅ User {user_id} soft deleted by {deleted_by}")
        
        return result.modified_count > 0
    except Exception as e:
        print(f"Error soft deleting user: {e}")
        return False


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against hash"""
    return pwd_context.verify(plain_password, hashed_password)


# ---------------- User Profile Management (NEW) ----------------
def update_user_profile(user_id, display_name: str) -> bool:
    """Update user's display name"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {"_id": user_id, "is_deleted": {"$ne": True}},
            {"$set": {"display_name": display_name, "updated_at": datetime.utcnow()}}
        )
        return result.matched_count > 0  # saving the same value is not a failure
    except Exception as e:
        print(f"Error updating user profile: {e}")
        return False


def update_user_password_hash(user_id, hashed_password: str) -> bool:
    """Update user's password hash"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {"_id": user_id, "is_deleted": {"$ne": True}},
            {"$set": {"hashed_password": hashed_password, "updated_at": datetime.utcnow()}}
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error updating user password: {e}")
        return False


def update_notification_settings(user_id, notification_prefs: dict) -> bool:
    """Update user's notification preferences"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {"_id": user_id, "is_deleted": {"$ne": True}},
            {"$set": {"notification_preferences": notification_prefs, "updated_at": datetime.utcnow()}}
        )
        return result.matched_count > 0  # saving the same value is not a failure
    except Exception as e:
        print(f"Error updating notification settings: {e}")
        return False


def delete_user_account(user_id) -> bool:
    """Permanently delete user account and all associated data"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        # 1. Delete all tracked pages for this user
        pages = pages_collection.find({"user_id": user_id})
        for page in pages:
            page_id = page["_id"]
            # Delete versions for each page
            versions_collection.delete_many({"page_id": page_id})
            # Delete change logs for each page
            changes_collection.delete_many({"page_id": page_id})
        
        # 2. Delete all tracked pages
        pages_collection.delete_many({"user_id": user_id})
        
        # 3. Delete all change logs for user
        changes_collection.delete_many({"user_id": user_id})
        
        # 4. Delete password reset tokens
        password_reset_tokens_collection.delete_many({"user_id": user_id})
        
        # 5. Finally, delete the user
        result = users_collection.delete_one({"_id": user_id})
        
        if result.deleted_count > 0:
            log_audit_event(
                operation="USER_PERMANENTLY_DELETED",
                user_id=str(user_id),
                performed_by="system",
                details="User account and all associated data permanently deleted"
            )
            print(f"✅ User {user_id} and all associated data deleted permanently")
            return True
        
        return False
    except Exception as e:
        print(f"Error deleting user account: {e}")
        return False


def get_user_settings(user_id):
    """Get user's notification settings"""
    if db is None:
        return None
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        user = users_collection.find_one(
            {"_id": user_id, "is_deleted": {"$ne": True}},
            {"notification_preferences": 1, "mfa_enabled": 1}
        )
        return user
    except Exception as e:
        print(f"Error getting user settings: {e}")
        return None


# ---------------- MFA Database Functions ----------------
def get_user_mfa_status(user_id):
    """Get MFA status for a user - EXCLUDE DELETED USERS"""
    if db is None:
        return None
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        user = users_collection.find_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "email": 1,
                "mfa_enabled": 1,
                "mfa_email": 1,
                "mfa_setup_completed": 1,
                "mfa_verified_at": 1,
                "mfa_session_token": 1,
                "notification_preferences": 1
            }
        )
        return user
    except Exception as e:
        print(f"Error getting user MFA status: {e}")
        return None


def update_user_mfa_status(user_id, update_data: dict):
    """Update user MFA settings - EXCLUDE DELETED USERS"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        update_data["updated_at"] = datetime.utcnow()
        
        result = users_collection.update_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {"$set": update_data}
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error updating user MFA status: {e}")
        return False


def update_user_mfa_code(user_id, mfa_code: str, expires_at: datetime):
    """Store MFA code for user - EXCLUDE DELETED USERS"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "$set": {
                    "mfa_code": mfa_code,
                    "mfa_code_expires": expires_at,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error updating user MFA code: {e}")
        return False


def clear_user_mfa_code(user_id):
    """Clear MFA code after successful verification - EXCLUDE DELETED USERS"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "$set": {
                    "mfa_code": None,
                    "mfa_code_expires": None,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error clearing user MFA code: {e}")
        return False


# ✅ NEW: MFA Session Management Functions for "Remember Me" feature

def update_user_mfa_session(user_id, mfa_verified_at: datetime, mfa_session_token: str) -> bool:
    """Update user's MFA session information for "Remember Me" feature"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "$set": {
                    "mfa_verified_at": mfa_verified_at,
                    "mfa_session_token": mfa_session_token,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error updating user MFA session: {e}")
        return False


def clear_user_mfa_session(user_id) -> bool:
    """Clear user's MFA session (for logout or session expiration)"""
    if db is None:
        return False
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        result = users_collection.update_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "$set": {
                    "mfa_verified_at": None,
                    "mfa_session_token": None,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error clearing user MFA session: {e}")
        return False


def get_user_mfa_session(user_id):
    """Get user's MFA session information"""
    if db is None:
        return None
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        user = users_collection.find_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "mfa_verified_at": 1,
                "mfa_session_token": 1,
                "email": 1
            }
        )
        return user
    except Exception as e:
        print(f"Error getting user MFA session: {e}")
        return None


def is_mfa_session_valid(user_id, mfa_session_token: str = None) -> tuple:
    """Check if MFA session is still valid (within 24 hours)"""
    if db is None:
        return False, "Database not available"
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        user = users_collection.find_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {
                "mfa_verified_at": 1,
                "mfa_session_token": 1,
                "email": 1
            }
        )
        
        if not user:
            return False, "User not found"
        
        mfa_verified_at = user.get("mfa_verified_at")
        stored_session_token = user.get("mfa_session_token")
        
        if not mfa_verified_at or not stored_session_token:
            return False, "No active MFA session"
        
        # Convert string to datetime if needed
        if isinstance(mfa_verified_at, str):
            try:
                mfa_verified_at = datetime.fromisoformat(mfa_verified_at.replace('Z', '+00:00'))
            except ValueError:
                return False, "Invalid session data"
        
        # Check if within 24 hours
        time_elapsed = datetime.utcnow() - mfa_verified_at
        if time_elapsed >= timedelta(hours=24):
            # Session expired, clear it
            clear_user_mfa_session(user_id)
            return False, "Session expired (more than 24 hours)"
        
        # Check token if provided
        if mfa_session_token and mfa_session_token != stored_session_token:
            return False, "Invalid session token"
        
        hours_remaining = 24 - (time_elapsed.total_seconds() / 3600)
        return True, f"Session valid for {hours_remaining:.1f} more hours"
        
    except Exception as e:
        print(f"Error checking MFA session validity: {e}")
        return False, "Internal server error"


def get_valid_mfa_sessions() -> list:
    """Get all users with valid MFA sessions (for cleanup or monitoring)"""
    if db is None:
        return []
    
    try:
        # Get all users with MFA sessions
        users = users_collection.find(
            {
                "mfa_verified_at": {"$ne": None},
                "mfa_session_token": {"$ne": None},
                "is_deleted": {"$ne": True}
            },
            {
                "email": 1,
                "mfa_verified_at": 1,
                "mfa_session_token": 1
            }
        )
        
        valid_sessions = []
        for user in users:
            mfa_verified_at = user.get("mfa_verified_at")
            if isinstance(mfa_verified_at, str):
                try:
                    mfa_verified_at = datetime.fromisoformat(mfa_verified_at.replace('Z', '+00:00'))
                except ValueError:
                    continue
            
            if mfa_verified_at and (datetime.utcnow() - mfa_verified_at) < timedelta(hours=24):
                valid_sessions.append(user)
        
        return valid_sessions
    except Exception as e:
        print(f"Error getting valid MFA sessions: {e}")
        return []


def cleanup_expired_mfa_sessions() -> int:
    """Clean up expired MFA sessions (older than 24 hours)"""
    if db is None:
        return 0
    
    try:
        # Calculate cutoff time (24 hours ago)
        cutoff_time = datetime.utcnow() - timedelta(hours=24)
        
        # Convert to string if stored as string, or keep as datetime
        result = users_collection.update_many(
            {
                "mfa_verified_at": {"$lt": cutoff_time},
                "mfa_verified_at": {"$ne": None},
                "is_deleted": {"$ne": True}
            },
            {
                "$set": {
                    "mfa_verified_at": None,
                    "mfa_session_token": None,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        
        if result.modified_count > 0:
            print(f"✅ Cleaned up {result.modified_count} expired MFA sessions")
        
        return result.modified_count
    except Exception as e:
        print(f"Error cleaning up expired MFA sessions: {e}")
        return 0


def verify_user_mfa_code(user_id, input_code: str):
    """Verify if MFA code is valid - EXCLUDE DELETED USERS"""
    if db is None:
        return False, "Database not available"
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        user = users_collection.find_one(
            {
                "_id": user_id,
                "is_deleted": {"$ne": True}
            },
            {"mfa_code": 1, "mfa_code_expires": 1, "mfa_enabled": 1}
        )
        
        if not user:
            return False, "User not found or deleted"
        
        # ✅ MFA is required for all logins (handled in auth.py)
        # This function just validates the code
        if not user.get("mfa_code"):
            return False, "No MFA code found. Please request a new code."
        
        stored_code = user.get("mfa_code")
        expires_at = user.get("mfa_code_expires")
        
        if not stored_code:
            return False, "No MFA code found. Please request a new code."
        
        if expires_at and datetime.utcnow() >= expires_at:
            return False, "MFA code has expired. Please request a new code."
        
        if stored_code != input_code:
            return False, "Invalid MFA code. Please try again."
        
        return True, "Code is valid"
    except Exception as e:
        print(f"Error verifying MFA code: {e}")
        return False, "Internal server error"


def get_users_with_mfa_enabled():
    """Get all users with MFA enabled - EXCLUDE DELETED USERS"""
    if db is None:
        return []
    
    try:
        users = users_collection.find(
            {
                "mfa_enabled": True,
                "is_deleted": {"$ne": True}
            },
            {"email": 1, "mfa_email": 1, "mfa_setup_completed": 1, "created_at": 1}
        )
        return list(users)
    except Exception as e:
        print(f"Error getting users with MFA enabled: {e}")
        return []


def get_expired_mfa_codes():
    """Get expired MFA codes that should be cleaned up - EXCLUDE DELETED USERS"""
    if db is None:
        return []
    
    try:
        expired_users = users_collection.find(
            {
                "mfa_code": {"$ne": None},
                "mfa_code_expires": {"$lt": datetime.utcnow()},
                "is_deleted": {"$ne": True}
            },
            {"email": 1, "mfa_code_expires": 1}
        )
        return list(expired_users)
    except Exception as e:
        print(f"Error getting expired MFA codes: {e}")
        return []


# ---------------- Password Reset Token Operations ----------------
def create_password_reset_token(token: str, user_id: ObjectId, expires_at: datetime) -> bool:
    """Create a new password reset token - CHECK USER NOT DELETED"""
    if db is None:
        return False
    
    if isinstance(user_id, str):
        try:
            user_id = ObjectId(user_id)
        except:
            return False
    
    user = users_collection.find_one({
        "_id": user_id,
        "is_deleted": {"$ne": True}
    })
    
    if not user:
        return False
    
    token_doc = {
        "token": token,
        "user_id": user_id,
        "created_at": datetime.utcnow(),
        "expires_at": expires_at,
        "used": False,
        "used_at": None
    }
    
    try:
        result = password_reset_tokens_collection.insert_one(token_doc)
        return result.inserted_id is not None
    except DuplicateKeyError:
        return False
    except Exception as e:
        print(f"Error creating password reset token: {e}")
        return False


def get_valid_password_reset_token(token: str):
    """Get a valid, unused password reset token"""
    if db is None:
        return None
    
    try:
        token_record = password_reset_tokens_collection.find_one({
            "token": token,
            "used": False,
            "expires_at": {"$gt": datetime.utcnow()}
        })
        return token_record
    except Exception as e:
        print(f"Error getting password reset token: {e}")
        return None


def mark_password_reset_token_used(token: str) -> bool:
    """Mark a password reset token as used"""
    if db is None:
        return False
    
    try:
        result = password_reset_tokens_collection.update_one(
            {"token": token},
            {
                "$set": {
                    "used": True,
                    "used_at": datetime.utcnow()
                }
            }
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error marking password reset token as used: {e}")
        return False


def update_user_password(user_id: ObjectId, new_password: str) -> bool:
    """Update a user's password - CHECK USER NOT DELETED"""
    if db is None:
        return False
    
    if isinstance(user_id, str):
        try:
            user_id = ObjectId(user_id)
        except:
            return False
    
    user = users_collection.find_one({
        "_id": user_id,
        "is_deleted": {"$ne": True}
    })
    
    if not user:
        return False
    
    hashed_password = pwd_context.hash(new_password)
    
    try:
        result = users_collection.update_one(
            {"_id": user_id},
            {
                "$set": {
                    "hashed_password": hashed_password,
                    "updated_at": datetime.utcnow(),
                    "password_changed_at": datetime.utcnow()  # older login tokens stop working
                },
                "$unset": {"mfa_session_token": "", "mfa_verified_at": "", "login_failures": "", "login_locked_until": ""}
            }
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error updating user password: {e}")
        return False


# ---------------- Password guessing limit ----------------
MAX_LOGIN_FAILURES = 10
LOGIN_LOCK_MINUTES = 15


def record_login_failure(user_id):
    user = users_collection.find_one_and_update(
        {"_id": user_id}, {"$inc": {"login_failures": 1}}, return_document=True)
    if user and user.get("login_failures", 0) >= MAX_LOGIN_FAILURES:
        users_collection.update_one({"_id": user_id}, {"$set": {
            "login_failures": 0,
            "login_locked_until": datetime.utcnow() + timedelta(minutes=LOGIN_LOCK_MINUTES)}})


def clear_login_failures(user_id):
    users_collection.update_one({"_id": user_id}, {"$unset": {"login_failures": "", "login_locked_until": ""}})


# ---------------- MFA sign-in challenge ----------------
MAX_MFA_ATTEMPTS = 5


def start_mfa_challenge(user_id):
    """Called only after the password was verified."""
    users_collection.update_one(
        {"_id": user_id},
        {"$set": {"mfa_pending_until": datetime.utcnow() + timedelta(minutes=30), "mfa_attempts": 0}}
    )


def take_mfa_attempt(user_id) -> bool:
    """Count one guess. Atomic, so parallel requests cannot exceed the limit."""
    result = users_collection.update_one(
        {"_id": user_id, "mfa_attempts": {"$not": {"$gte": MAX_MFA_ATTEMPTS}}},
        {"$inc": {"mfa_attempts": 1}}
    )
    return result.modified_count == 1


def end_mfa_challenge(user_id):
    users_collection.update_one({"_id": user_id}, {"$unset": {"mfa_pending_until": ""}})


# ---------------- Tracked Pages ----------------
def get_tracked_pages(user_id, active_only: bool = True):
    """Get all tracked pages for a user - CHECK USER NOT DELETED"""
    if db is None:
        return []
    
    if isinstance(user_id, str):
        user_id = ObjectId(user_id)
    
    user = users_collection.find_one({
        "_id": user_id,
        "is_deleted": {"$ne": True}
    })
    
    if not user:
        return []
    
    query = {"user_id": user_id}
    if active_only:
        query["is_active"] = True
    pages = pages_collection.find(query).sort("created_at", DESCENDING)
    return list(pages)


def get_tracked_page(page_id: str):
    """Get a single tracked page by ID"""
    if db is None:
        return None
    try:
        page = pages_collection.find_one({"_id": ObjectId(page_id)})
        return page
    except:
        return None


def create_tracked_page(page_data: dict, user_id):
    """Create a new tracked page with versioning config - CHECK USER NOT DELETED"""
    if db is None:
        return None
    
    if isinstance(user_id, str):
        user_id = ObjectId(user_id)
    
    user = users_collection.find_one({
        "_id": user_id,
        "is_deleted": {"$ne": True}
    })
    
    if not user:
        return None
    
    # ✅ ADDED: Default versioning configuration
    page_doc = {
        "user_id": user_id,
        "url": page_data["url"],
        "display_name": page_data.get("display_name") or page_data["url"],
        "check_interval_minutes": page_data.get("check_interval_minutes", 1440),
        "is_active": True,
        "created_at": datetime.utcnow(),
        "last_checked": None,
        "last_change_detected": None,
        "current_version_id": None,
        # ✅ SMART VERSIONING CONFIG
        "versioning_config": {
            "min_change_threshold": 0.05,
            "require_significant_keywords": True,
            "max_versions_kept": 50,
            "check_structural_changes": True,
            "prune_strategy": "significant_only",
            "notification_threshold": 0.3
        }
    }
    
    try:
        result = pages_collection.insert_one(page_doc)
        page_doc["_id"] = result.inserted_id
        return page_doc
    except DuplicateKeyError:
        return None


def update_tracked_page(page_id: str, update_data: dict) -> bool:
    """Update a tracked page"""
    if db is None:
        return False
    
    update_data_copy = update_data.copy()
    if "current_version_id" in update_data_copy and isinstance(update_data_copy["current_version_id"], str):
        update_data_copy["current_version_id"] = ObjectId(update_data_copy["current_version_id"])
    
    try:
        result = pages_collection.update_one({"_id": ObjectId(page_id)}, {"$set": update_data_copy})
        return result.modified_count > 0
    except:
        return False


def delete_tracked_page(page_id: str) -> bool:
    """Delete a tracked page by ID"""
    if db is None:
        return False
    try:
        result = pages_collection.delete_one({"_id": ObjectId(page_id)})
        return result.deleted_count > 0
    except:
        return False


def get_tracked_page_by_url(url: str, user_id):
    """Find a tracked page by its URL for a specific user - CHECK USER NOT DELETED"""
    if db is None:
        return None

    if isinstance(user_id, str):
        try:
            user_id = ObjectId(user_id)
        except:
            return None
    
    user = users_collection.find_one({
        "_id": user_id,
        "is_deleted": {"$ne": True}
    })
    
    if not user:
        return None

    try:
        return pages_collection.find_one({"url": url, "user_id": user_id})
    except Exception as e:
        print(f"Error finding page by URL: {e}")
        return None


def get_user_page_count(user_id: str) -> int:
    """Count how many pages a user currently has - CHECK USER NOT DELETED"""
    if db is None:
        return 0
    
    try:
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        
        user = users_collection.find_one({
            "_id": user_id,
            "is_deleted": {"$ne": True}
        })
        
        if not user:
            return 0
        
        count = pages_collection.count_documents({"user_id": user_id})
        return count
    except Exception as e:
        print(f"Error counting user pages: {e}")
        return 0


# ---------------- Page Versions - UPDATED FOR SMART VERSIONING AND AI SUMMARIES ----------------
def create_page_version(
    page_id: str, 
    text_content: str, 
    url: str, 
    html_content: str = None,
    significance_score: float = 1.0,
    change_metrics: Optional[Dict[str, Any]] = None,
    metadata: Optional[Dict[str, Any]] = None,
    ai_summary: Optional[Dict[str, Any]] = None
):
    """✅ UPDATED: Create a new page version with smart versioning and AI summary fields"""
    if db is None:
        return None
    
    # Calculate hashes for content
    content_hash = calculate_content_hash(text_content)
    checksum = calculate_quick_checksum(text_content)
    
    # Check for duplicate content
    duplicate = get_content_duplicate(page_id, content_hash)
    if duplicate:
        print(f"⚠️  Duplicate content detected for page {page_id}. Skipping version creation.")
        return duplicate
    
    version = {
        "page_id": ObjectId(page_id),
        "timestamp": datetime.utcnow(),
        "text_content": text_content,
        "html_content": html_content,
        
        # ✅ SMART VERSIONING FIELDS
        "content_hash": content_hash,
        "checksum": checksum,
        "change_significance_score": significance_score,
        "change_metrics": change_metrics or {
            "content_length": len(text_content),
            "word_count": len(text_content.split()) if text_content else 0,
            "similarity_score": 100.0,
            "change_percentage": 0.0
        },
        
        # ✅ NEW: AI Summary field
        "ai_summary": ai_summary,
        
        "metadata": {
            "url": url,
            "content_length": len(text_content),
            "word_count": len(text_content.split()) if text_content else 0,
            "html_content_length": len(html_content) if html_content else 0,
            "fetched_at": datetime.utcnow().isoformat(),
            "store_reason": "significant_change" if significance_score >= 0.3 else "first_version",
            "versioning_metadata": metadata or {}
        },
    }
    
    try:
        result = versions_collection.insert_one(version)
        version["_id"] = result.inserted_id
        
        summary_status = "with AI summary" if ai_summary else "without AI summary"
        print(f"✅ Created version {version['_id']} for page {page_id} {summary_status} (significance: {significance_score})")
        return version
    except Exception as e:
        print(f"❌ Error creating page version: {e}")
        return None


def update_version_with_ai_summary(version_id: str, ai_summary: Dict[str, Any]) -> bool:
    """✅ NEW: Update a version with an AI summary"""
    if db is None:
        return False
    
    try:
        result = versions_collection.update_one(
            {"_id": ObjectId(version_id)},
            {"$set": {"ai_summary": ai_summary}}
        )
        return result.modified_count > 0
    except Exception as e:
        print(f"Error updating version with AI summary: {e}")
        return False


def get_page_versions(page_id: str, limit: int = 10, significant_only: bool = False, with_ai_summary_only: bool = False):
    """✅ UPDATED: Get page versions for a specific page with filtering options"""
    if db is None:
        return []
    
    try:
        query = {"page_id": ObjectId(page_id)}
        if significant_only:
            query["change_significance_score"] = {"$gte": 0.3}
        if with_ai_summary_only:
            query["ai_summary"] = {"$exists": True, "$ne": None}
        
        versions = versions_collection.find(query).sort("timestamp", DESCENDING).limit(limit)
        return list(versions)
    except Exception as e:
        print(f"Error getting page versions: {e}")
        return []


def get_versions_with_ai_summaries(page_id: str, limit: int = 10):
    """✅ NEW: Get versions that have AI summaries"""
    return get_page_versions(page_id, limit=limit, with_ai_summary_only=True)


def get_significant_page_versions(page_id: str, limit: int = 10):
    """✅ Get only significant versions for a page"""
    return get_page_versions(page_id, limit=limit, significant_only=True)


def get_latest_page_version(page_id: str, significant_only: bool = False):
    """✅ UPDATED: Get the most recent version of a page with filtering"""
    if db is None:
        return None
    
    try:
        query = {"page_id": ObjectId(page_id)}
        if significant_only:
            query["change_significance_score"] = {"$gte": 0.3}
        
        version = versions_collection.find_one(
            query,
            sort=[("timestamp", DESCENDING)]
        )
        return version
    except Exception as e:
        print(f"Error getting latest page version: {e}")
        return None


def get_previous_version(page_id: str, current_version_id: str = None):
    """✅ NEW: Get the version before the specified one (or latest if not specified)"""
    if db is None:
        return None
    
    try:
        if current_version_id:
            # Get timestamp of current version
            current_version = versions_collection.find_one(
                {"_id": ObjectId(current_version_id)}
            )
            if not current_version:
                return None
            
            # Find version before this timestamp
            previous = versions_collection.find_one(
                {
                    "page_id": ObjectId(page_id),
                    "timestamp": {"$lt": current_version["timestamp"]}
                },
                sort=[("timestamp", DESCENDING)]
            )
            return previous
        else:
            # Get the second most recent version
            versions = list(versions_collection.find(
                {"page_id": ObjectId(page_id)},
                sort=[("timestamp", DESCENDING)],
                limit=2
            ))
            return versions[1] if len(versions) > 1 else None
    except Exception as e:
        print(f"Error getting previous version: {e}")
        return None


def get_version_by_id(version_id: str):
    """✅ NEW: Get a specific version by ID"""
    if db is None:
        return None
    
    try:
        version = versions_collection.find_one({"_id": ObjectId(version_id)})
        return version
    except Exception as e:
        print(f"Error getting version by ID: {e}")
        return None


def prune_old_versions(page_id: str, keep_count: int = 50, keep_significant: bool = True, keep_versions_with_ai: bool = True):
    """✅ UPDATED: Prune old versions, keeping important ones and those with AI summaries"""
    if db is None:
        return 0
    
    try:
        # Get all versions sorted by timestamp
        all_versions = list(versions_collection.find(
            {"page_id": ObjectId(page_id)},
            sort=[("timestamp", -1)]
        ))
        
        if len(all_versions) <= keep_count:
            return 0  # Nothing to prune
        
        versions_to_keep = []
        
        # Always keep the oldest version
        oldest = all_versions[-1]
        versions_to_keep.append(str(oldest["_id"]))
        
        # Keep versions with high significance scores
        if keep_significant:
            for version in all_versions:
                if version.get("change_significance_score", 0) >= 0.3:
                    version_id = str(version["_id"])
                    if version_id not in versions_to_keep:
                        versions_to_keep.append(version_id)
        
        # Keep versions with AI summaries
        if keep_versions_with_ai:
            for version in all_versions:
                if version.get("ai_summary") is not None:
                    version_id = str(version["_id"])
                    if version_id not in versions_to_keep:
                        versions_to_keep.append(version_id)
        
        # If we still need more, keep versions spaced over time
        if len(versions_to_keep) < keep_count:
            time_step = len(all_versions) // (keep_count - len(versions_to_keep))
            for i in range(0, len(all_versions), max(1, time_step)):
                if len(versions_to_keep) >= keep_count:
                    break
                version_id = str(all_versions[i]["_id"])
                if version_id not in versions_to_keep:
                    versions_to_keep.append(version_id)
        
        # Ensure we don't keep more than max
        versions_to_keep = versions_to_keep[:keep_count]
        
        # Delete old versions
        deleted_count = 0
        for version in all_versions:
            version_id = str(version["_id"])
            if version_id not in versions_to_keep:
                versions_collection.delete_one({"_id": version["_id"]})
                deleted_count += 1
        
        if deleted_count > 0:
            print(f"✅ Pruned {deleted_count} old versions for page {page_id}")
        
        return deleted_count
    except Exception as e:
        print(f"Error pruning old versions: {e}")
        return 0


def get_versioning_statistics(page_id: str):
    """✅ UPDATED: Get statistics about versions for a page including AI summary stats"""
    if db is None:
        return {}
    
    try:
        all_versions = list(versions_collection.find(
            {"page_id": ObjectId(page_id)}
        ))
        
        total_versions = len(all_versions)
        significant_versions = len([v for v in all_versions if v.get("change_significance_score", 0) >= 0.3])
        versions_with_ai = len([v for v in all_versions if v.get("ai_summary") is not None])
        
        avg_significance = 0.0
        if total_versions > 0:
            avg_significance = sum(v.get("change_significance_score", 0) for v in all_versions) / total_versions
        
        # Get size information
        total_size = sum(len(v.get("text_content", "")) for v in all_versions)
        
        return {
            "total_versions": total_versions,
            "significant_versions": significant_versions,
            "versions_with_ai_summaries": versions_with_ai,
            "insignificant_versions": total_versions - significant_versions,
            "average_significance_score": round(avg_significance, 3),
            "total_content_size_kb": round(total_size / 1024, 2),
            "storage_efficiency_percentage": round((significant_versions / total_versions * 100) if total_versions > 0 else 100, 1),
            "ai_coverage_percentage": round((versions_with_ai / total_versions * 100) if total_versions > 0 else 0, 1),
            "oldest_version": all_versions[-1]["timestamp"] if all_versions else None,
            "newest_version": all_versions[0]["timestamp"] if all_versions else None
        }
    except Exception as e:
        print(f"Error getting versioning statistics: {e}")
        return {}


# ---------------- Change Logs ----------------
def create_change_log(change_data: dict):
    """Create a new change log entry"""
    if db is None:
        return None
    
    change_data_copy = change_data.copy()
    
    if "page_id" in change_data_copy and isinstance(change_data_copy["page_id"], str):
        change_data_copy["page_id"] = ObjectId(change_data_copy["page_id"])
    if "user_id" in change_data_copy and isinstance(change_data_copy["user_id"], str):
        change_data_copy["user_id"] = ObjectId(change_data_copy["user_id"])
    
    if "timestamp" not in change_data_copy:
        change_data_copy["timestamp"] = datetime.utcnow()
    
    try:
        result = changes_collection.insert_one(change_data_copy)
        return str(result.inserted_id)
    except:
        return None


def get_change_logs_for_page(page_id: str, limit: int = 20):
    """Get change logs for a specific page"""
    if db is None:
        return []
    try:
        changes = changes_collection.find({"page_id": ObjectId(page_id)}).sort("timestamp", DESCENDING).limit(limit)
        return list(changes)
    except:
        return []


def get_change_logs_for_user(user_id, limit: int = 20):
    """Get change logs for a specific user - CHECK USER NOT DELETED"""
    if db is None:
        return []
    
    if isinstance(user_id, str):
        user_id = ObjectId(user_id)
    
    user = users_collection.find_one({
        "_id": user_id,
        "is_deleted": {"$ne": True}
    })
    
    if not user:
        return []
    
    try:
        changes = changes_collection.find({"user_id": user_id}).sort("timestamp", DESCENDING).limit(limit)
        return list(changes)
    except:
        return []


# ---------------- Additional utility functions for scheduler ----------------
def get_all_active_pages():
    """Get all active pages across all users"""
    if db is None:
        return []
    try:
        pages = pages_collection.find({"is_active": True})
        return list(pages)
    except:
        return []


def get_pages_due_for_check():
    """Get pages that are due for checking based on their interval"""
    if db is None:
        return []
    try:
        now = datetime.utcnow()
        pages = pages_collection.find({
            "is_active": True,
            "$or": [
                {"last_checked": None},
                {"last_checked": {"$lte": now}}
            ]
        })
        return list(pages)
    except:
        return []


# ---------------- MFA Cleanup Task ----------------
def cleanup_expired_mfa_codes():
    """Clean up expired MFA codes safely (doesn't delete users)"""
    if db is None:
        return 0
    
    try:
        result = users_collection.update_many(
            {
                "mfa_code": {"$ne": None},
                "mfa_code_expires": {"$lt": datetime.utcnow()},
                "is_deleted": {"$ne": True}
            },
            {
                "$set": {
                    "mfa_code": None,
                    "mfa_code_expires": None,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        
        if result.modified_count > 0:
            print(f"✅ Cleaned {result.modified_count} expired MFA codes (users not deleted)")
        
        return result.modified_count
    except Exception as e:
        print(f"Error cleaning up expired MFA codes: {e}")
        return 0


# ---------------- Audit Logging ----------------
def log_audit_event(operation: str, user_id: str, performed_by: str = "system", details: str = "", ip_address: str = None):
    """Log audit events for tracking user operations"""
    if db is None:
        return False
    
    try:
        audit_log = {
            "timestamp": datetime.utcnow(),
            "operation": operation,
            "user_id": user_id,
            "performed_by": performed_by,
            "details": details,
            "ip_address": ip_address
        }
        
        result = audit_logs_collection.insert_one(audit_log)
        
        sensitive_operations = ["USER_DELETED", "USER_SOFT_DELETED", "LOGIN_FAILED", "PASSWORD_RESET"]
        if operation in sensitive_operations:
            print(f"🔍 AUDIT: {operation} - User: {user_id} - By: {performed_by}")
        
        return result.inserted_id is not None
    except Exception as e:
        print(f"⚠️  Audit logging failed: {e}")
        return False


def get_audit_logs(user_id: str = None, operation: str = None, limit: int = 100):
    """Retrieve audit logs (admin function)"""
    if db is None:
        return []
    
    try:
        query = {}
        if user_id:
            query["user_id"] = user_id
        if operation:
            query["operation"] = operation
        
        logs = audit_logs_collection.find(query).sort("timestamp", DESCENDING).limit(limit)
        return list(logs)
    except Exception as e:
        print(f"Error getting audit logs: {e}")
        return []


# ---------------- Database Health Check ----------------
def check_database_health():
    """Check database connection and health - UPDATED with AI summary stats"""
    if db is None:
        return {
            "status": "unhealthy",
            "message": "Database connection not established"
        }
    
    try:
        client.admin.command('ping')
        
        user_count = users_collection.count_documents({"is_deleted": {"$ne": True}})
        deleted_user_count = users_collection.count_documents({"is_deleted": True})
        page_count = pages_collection.count_documents({})
        mfa_enabled_count = users_collection.count_documents({"mfa_enabled": True, "is_deleted": {"$ne": True}})
        
        # MFA session stats
        active_mfa_sessions = users_collection.count_documents({
            "mfa_verified_at": {"$ne": None},
            "is_deleted": {"$ne": True}
        })
        
        # Version statistics with AI summaries
        total_versions = versions_collection.count_documents({})
        significant_versions = versions_collection.count_documents({"change_significance_score": {"$gte": 0.3}})
        versions_with_ai = versions_collection.count_documents({"ai_summary": {"$exists": True, "$ne": None}})
        
        efficiency = (significant_versions / total_versions * 100) if total_versions > 0 else 0
        ai_coverage = (versions_with_ai / total_versions * 100) if total_versions > 0 else 0
        
        # Check for TTL indexes
        indexes = users_collection.index_information()
        ttl_indexes = []
        for name, idx in indexes.items():
            if idx.get("expireAfterSeconds"):
                ttl_indexes.append({
                    "name": name,
                    "expireAfterSeconds": idx.get("expireAfterSeconds"),
                    "key": idx.get("key", {})
                })
        
        return {
            "status": "healthy",
            "message": "Database connection is working",
            "user_protection": {
                "active_users": user_count,
                "deleted_users": deleted_user_count,
                "ttl_indexes_found": len(ttl_indexes),
                "ttl_indexes": ttl_indexes,
                "protection_status": "SAFE" if len(ttl_indexes) == 0 else "WARNING"
            },
            "mfa_sessions": {
                "active_sessions": active_mfa_sessions,
                "session_policy": "24_hours_expiry"
            },
            "versioning_stats": {
                "total_versions": total_versions,
                "significant_versions": significant_versions,
                "versions_with_ai_summaries": versions_with_ai,
                "storage_efficiency": round(efficiency, 1),
                "ai_coverage_percentage": round(ai_coverage, 1)
            },
            "stats": {
                "total_pages": page_count,
                "users_with_mfa": mfa_enabled_count,
                "mfa_coverage_percentage": round((mfa_enabled_count / user_count * 100) if user_count > 0 else 100, 1)
            },
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "message": f"Database health check failed: {str(e)}",
            "timestamp": datetime.utcnow().isoformat()
        }


# ---------------- Database Dependency Function ----------------
def get_db():
    """Get database connection for FastAPI dependency injection"""
    return db