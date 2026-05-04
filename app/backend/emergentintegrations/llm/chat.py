import asyncio

class UserMessage:
    def __init__(self, text: str):
        self.text = text

class LlmChat:
    def __init__(self, api_key: str, session_id: str, system_message: str):
        self.api_key = api_key
        self.session_id = session_id
        self.system_message = system_message
        self.model = None

    def with_model(self, provider: str, model_name: str):
        self.model = f"{provider}/{model_name}"
        return self

    async def send_message(self, message: UserMessage):
        # This is a mock implementation that returns a generic response
        await asyncio.sleep(1)
        return "This is a mock clinical report based on the provided data. [MOCK LLM RESPONSE]"
