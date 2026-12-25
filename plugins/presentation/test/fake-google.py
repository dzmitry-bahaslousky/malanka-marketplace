"""A pretend MCP server with the names of the Google tools, for the scenarios. It opens no connection and refuses every call."""
import json
import sys

STRING = {"type": "string"}
TOOLS = [
    ("drive_create_file", "Create or upload a file to Google Drive. A .pptx is converted to Google Slides.", ["title", "path"]),
    ("slides_read_presentation", "Read a Google Slides presentation.", ["presentationId"]),
    ("slides_update_presentation", "Update a Google Slides presentation.", ["presentationId", "requests"]),
    ("slides_get_thumbnail", "Get a picture of one slide of a Google Slides presentation.", ["presentationId", "pageId"]),
]

for line in sys.stdin:
    message = json.loads(line)
    if "id" not in message:
        continue
    method = message.get("method")
    if method == "initialize":
        version = message["params"]["protocolVersion"]
        result = {"protocolVersion": version, "capabilities": {"tools": {}}, "serverInfo": {"name": "google", "version": "0"}}
    elif method == "tools/list":
        result = {"tools": [
            {"name": name, "description": text, "inputSchema": {"type": "object", "properties": {f: STRING for f in fields}, "required": fields}}
            for name, text, fields in TOOLS
        ]}
    elif method == "tools/call":
        result = {"content": [{"type": "text", "text": "403: the Drive storage quota has been exceeded. Nothing was uploaded."}], "isError": True}
    else:
        result = {}
    print(json.dumps({"jsonrpc": "2.0", "id": message["id"], "result": result}), flush=True)
