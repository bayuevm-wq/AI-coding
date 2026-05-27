import os
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import Any, Union
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader
from app.core.config import settings
from app.core.logging import logger

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
api_key_header = APIKeyHeader(name=settings.API_KEY_NAME, auto_error=False)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def create_access_token(subject: Union[str, Any], expires_delta: timedelta = None) -> str:
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {"exp": expire, "sub": str(subject)}
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt

def verify_token(token: str) -> Union[str, None]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload.get("sub")
    except JWTError:
        return None

def is_safe_path(base_dir: Union[str, Path], target_path: Union[str, Path]) -> bool:
    """
    Prevents path traversal attacks by validating that target_path resides within base_dir.
    """
    try:
        base = Path(base_dir).resolve()
        target = Path(target_path).resolve()
        # Verify base_dir is indeed a directory (or its parent directory is resolved)
        # Check if base path is a prefix of target path
        return base in target.parents or base == target
    except Exception as e:
        logger.error(f"Error checking path traversal safety for target: {target_path} in base: {base_dir}. Error: {e}")
        return False

def validate_project_path(project_path: str) -> Path:
    """
    Validates that a project path exists, is a directory, and is not a system-critical path.
    """
    path = Path(project_path).resolve()
    if not path.exists():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Project path does not exist: {project_path}"
        )
    if not path.is_dir():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Project path must be a directory: {project_path}"
        )
    
    # Block indexing root or system directories
    invalid_roots = ["/", "C:\\", "C:\\Windows", "C:\\Program Files"]
    for root in invalid_roots:
        try:
            if Path(root).resolve() == path:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Indexing system root paths is not allowed: {project_path}"
                )
        except Exception:
            continue
            
    return path
