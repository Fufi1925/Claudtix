"""Give waiting storage reads enough threads on small servers.

Python derives its default from the CPU count: five threads on one core. Those
threads mostly wait for the database, so a few slow reads blocked all others.
Threads start only when needed.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import os


def size() -> int:
    return max(16, min(32, (os.cpu_count() or 1) + 4))


def install(name: str) -> None:
    asyncio.get_running_loop().set_default_executor(
        ThreadPoolExecutor(max_workers=size(), thread_name_prefix=name))
