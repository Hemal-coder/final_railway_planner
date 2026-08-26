from abc import ABC, abstractmethod
import pandas as pd
from typing import Any

class BaseAdapter(ABC):
    source_system: str = ''
    
    @abstractmethod
    async def fetch(self, source: Any) -> pd.DataFrame:
        pass
    
    @abstractmethod
    def validate(self, df: pd.DataFrame, field_mapping: dict) -> tuple:
        # Returns (valid_df, list[errors], list[warnings])
        pass
    
    @abstractmethod
    def normalize(self, df: pd.DataFrame, field_mapping: dict) -> list:
        # Returns list of dicts matching internal schema
        pass
