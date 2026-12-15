from fastapi import APIRouter

from app.schemas.chat import ChatRequest, ChatResponse, ErrorResponse, ModelInfo
from app.services.chat_service import handle_chat
from app.services.model_service import list_models

router = APIRouter(tags=["chat"])


@router.post(
    "/chat",
    response_model=ChatResponse,
    responses={422: {"model": ErrorResponse}, 502: {"model": ErrorResponse}, 503: {"model": ErrorResponse}, 504: {"model": ErrorResponse}},
)
async def chat(req: ChatRequest) -> ChatResponse:
    return await handle_chat(req)


@router.get("/models", response_model=list[ModelInfo])
async def models() -> list[ModelInfo]:
    return list_models()
