# model.py - FIXED FOR 13D STATE VECTORS
from pydantic import BaseModel, Field, validator
from typing import List, Dict, Optional, Any


class PredictReq(BaseModel):
    """Request model for /predict endpoint - accepts 10..16 elements"""
    user_id: str = Field(..., description="Unique user identifier")
    state: List[float] = Field(..., description="State vector (RL: 10D, Bandit: 13-16D)")
    mode: str = Field(default="bandit", description="Prediction mode: 'bandit' or 'rl'")
    manual_action: Optional[int] = Field(None, description="User's manual action for feedback")
    metrics: Optional[Dict[str, Any]] = Field(None, description="Additional metrics")

    @validator('state')
    def validate_state(cls, v):
        if len(v) < 10 or len(v) > 16:
            raise ValueError(f"State vector must have between 10 and 16 elements, got {len(v)}")
        if not all(isinstance(x, (int, float)) for x in v):
            raise ValueError("All state elements must be numeric")
        if not all(0 <= x <= 1 for x in v):
            raise ValueError("All state elements must be between 0 and 1")
        return v

    @validator('mode')
    def validate_mode(cls, v):
        if v.lower() not in ['bandit', 'rl']:
            raise ValueError("Mode must be 'bandit' or 'rl'")
        return v.lower()

    @validator('manual_action')
    def validate_action(cls, v):
        if v is not None and (v < 0 or v > 6):
            raise ValueError("Action must be between 0 and 6")
        return v


from pydantic import BaseModel
from typing import Optional, Dict, Any

class PredictResp(BaseModel):
    model_used: str
    action: int
    action_name: str
    reward: Optional[float] = None
    confidence: Optional[float] = None
    info: Optional[Dict[str, Any]] = None


class MCPRequest(BaseModel):
    """Request model for MCP (natural language) endpoint"""
    user_id: str = Field(..., description="Unique user identifier")
    text: str = Field(..., description="Natural language query from user")

    @validator('text')
    def validate_text(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError("Text cannot be empty")
        if len(v) > 500:
            raise ValueError("Text too long (max 500 characters)")
        return v.strip()


class MCPResponse(BaseModel):
    """Response model for MCP endpoint"""
    action_name: str = Field(..., description="Detected action name")
    confidence: float = Field(..., description="Detection confidence (0-1)")
    raw_text: str = Field(..., description="Original user text")
    suggestions: List[str] = Field(default_factory=list, description="Alternative suggestions")


class TrainUserRequest(BaseModel):
    """Request model for training user-specific model"""
    user_id: str = Field(..., description="User to train model for")
    total_timesteps: int = Field(default=5000, description="Training timesteps")

    @validator('total_timesteps')
    def validate_timesteps(cls, v):
        if v < 100 or v > 100000:
            raise ValueError("Timesteps must be between 100 and 100,000")
        return v


class TrainGlobalRequest(BaseModel):
    """Request model for training global model"""
    total_timesteps: int = Field(default=20000, description="Training timesteps")
    min_feedback_samples: int = Field(default=10, description="Minimum feedback samples required")

    @validator('total_timesteps')
    def validate_timesteps(cls, v):
        if v < 1000 or v > 500000:
            raise ValueError("Timesteps must be between 1,000 and 500,000")
        return v


class TrainResponse(BaseModel):
    """Response model for training endpoints"""
    message: str = Field(..., description="Status message")
    path: str = Field(..., description="Path to saved model")
    training_time: Optional[float] = Field(None, description="Training duration in seconds")
    metrics: Optional[Dict[str, float]] = Field(None, description="Training metrics")


class UserHistoryResponse(BaseModel):
    """Response model for user history endpoint"""
    user_id: str
    feedback: List[Dict[str, Any]]
    predictions: List[Dict[str, Any]]
    summary: Optional[Dict[str, Any]] = None


class ResetResponse(BaseModel):
    """Response model for reset endpoint"""
    message: str
    user_id: str
    timestamp: str


class HealthResponse(BaseModel):
    """Response model for health check"""
    status: str
    message: str
    models_loaded: Dict[str, bool]
    database_connected: bool
    timestamp: str
