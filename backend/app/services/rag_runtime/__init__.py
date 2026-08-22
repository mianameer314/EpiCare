"""Production adapter for the frozen EpiCare RAG research package."""

from .service import RAGNotReadyError, get_rag_runtime

__all__ = ["RAGNotReadyError", "get_rag_runtime"]
