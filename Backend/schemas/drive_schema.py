from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict


class EnsureDriveFoldersRequest(BaseModel):
    access_token: Optional[str] = None


class DriveFoldersResponse(BaseModel):
    root_folder_id: str
    root_folder_name: str
    user_folder_id: str
    user_folder_name: str


class ChatCVItemResponse(BaseModel):
    id: int
    cvData: Any = None
    filePath: str
    drive_file_id: Optional[str] = None
    created_by: int
    created_at: datetime
    deleted: bool

    model_config = ConfigDict(from_attributes=True)


class UploadPendingChatCVsRequest(BaseModel):
    access_token: Optional[str] = None
    chat_cv_ids: Optional[list[int]] = None


class UploadedDriveFileItem(BaseModel):
    chat_cv_id: int
    filePath: str
    drive_file_id: str
    name: Optional[str] = None
    webViewLink: Optional[str] = None


class FailedDriveUploadItem(BaseModel):
    chat_cv_id: int
    filePath: str
    error: str


class UploadPendingChatCVsResponse(BaseModel):
    folder: DriveFoldersResponse
    uploaded: list[UploadedDriveFileItem]
    failed: list[FailedDriveUploadItem]
    uploaded_count: int
    failed_count: int
