"""LLM wrapper. The LLM only explains existing scores; it never creates or changes a signal."""

from app.llm.client import LLMError, LLMResult, complete

__all__ = ["LLMError", "LLMResult", "complete"]
