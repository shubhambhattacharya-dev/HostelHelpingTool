from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field, ValidationError
from sqlmodel import Session

from app.database import get_session
from app.routers.guest_requests import submit_guest_request
from app.routers.review_items import list_review_items
from app.routers.rooms import assign_cleaner, list_rooms
from app.schemas import AssignIn, GuestRequestIn

router = APIRouter(prefix="/api/mcp", tags=["mcp"])

MCP_PROTOCOL_VERSION = "2024-11-05"

TOOLS_SPEC: list[dict[str, Any]] = [
    {
        "name": "list_rooms",
        "description": "List all hotel rooms with current status, cleaner assignment, and nested housekeeping tasks.",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    {
        "name": "triage_guest_message",
        "description": "Parse an untrusted guest message through the AI waterfall and deterministic safety gate; creates tasks or routes ambiguous/unsafe requests to Needs Review.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "message": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 1000,
                    "description": "Raw guest message text",
                }
            },
            "required": ["message"],
            "additionalProperties": False,
        },
    },
    {
        "name": "assign_cleaner",
        "description": "Assign a housekeeper to a specific room number.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "room_number": {"type": "string", "minLength": 1, "maxLength": 20},
                "cleaner": {"type": "string", "minLength": 1, "maxLength": 60},
            },
            "required": ["room_number", "cleaner"],
            "additionalProperties": False,
        },
    },
    {
        "name": "list_pending_reviews",
        "description": "List pending human-in-the-loop review items in FIFO order.",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
]


class JsonRpcRequest(BaseModel):
    jsonrpc: str = Field(default="2.0")
    id: int | str | None = None
    method: str
    params: dict[str, Any] = Field(default_factory=dict)


def _rpc_ok(req_id: int | str | None, result: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": jsonable_encoder(result)}


def _rpc_err(req_id: int | str | None, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def _tool_result(data: Any, *, is_error: bool = False) -> dict[str, Any]:
    return {
        "content": [
            {"type": "text", "text": json.dumps(jsonable_encoder(data), ensure_ascii=False)}
        ],
        "structuredContent": jsonable_encoder(data),
        "isError": is_error,
    }


@router.post("")
def handle_mcp_rpc(
    req: JsonRpcRequest,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    if req.jsonrpc != "2.0":
        return _rpc_err(req.id, -32600, "Invalid Request: jsonrpc must be '2.0'")

    if req.method == "initialize":
        return _rpc_ok(
            req.id,
            {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": {
                    "name": "butler-housekeeping-mcp",
                    "version": "1.0.0",
                },
            },
        )

    if req.method == "tools/list":
        return _rpc_ok(req.id, {"tools": TOOLS_SPEC})

    if req.method == "tools/call":
        tool_name = req.params.get("name")
        arguments = req.params.get("arguments") or {}
        if not isinstance(tool_name, str) or not isinstance(arguments, dict):
            return _rpc_err(req.id, -32602, "Invalid params: expected string 'name' and object 'arguments'")

        try:
            if tool_name == "list_rooms":
                data = list_rooms(session=session)
                return _rpc_ok(req.id, _tool_result(data))

            if tool_name == "list_pending_reviews":
                data = list_review_items(status="pending", session=session)
                return _rpc_ok(req.id, _tool_result(data))

            if tool_name == "triage_guest_message":
                payload = GuestRequestIn.model_validate({"message": arguments.get("message", "")})
                data = submit_guest_request(payload=payload, session=session)
                return _rpc_ok(req.id, _tool_result(data))

            if tool_name == "assign_cleaner":
                room_number = str(arguments.get("room_number", "")).strip()
                if not room_number:
                    return _rpc_err(req.id, -32602, "Invalid params: room_number is required")
                payload = AssignIn.model_validate({"cleaner": arguments.get("cleaner", "")})
                data = assign_cleaner(payload=payload, room_number=room_number, session=session)
                return _rpc_ok(req.id, _tool_result(data))

            return _rpc_err(req.id, -32601, f"Unknown tool: {tool_name}")

        except ValidationError as exc:
            return _rpc_err(req.id, -32602, f"Invalid params ({exc.error_count()} validation error(s))")
        except HTTPException as exc:
            return _rpc_ok(
                req.id,
                _tool_result({"error": exc.detail, "status_code": exc.status_code}, is_error=True),
            )

    return _rpc_err(req.id, -32601, f"Method not found: {req.method}")
