"""Request schema base: camelCase is canonical, snake_case is accepted too."""
from pydantic import BaseModel, ConfigDict


def to_camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(w.capitalize() for w in rest)


class ApiModel(BaseModel):
    """Accept snake_case and camelCase for the same field, so no caller has to guess."""
    model_config = ConfigDict(populate_by_name=True, alias_generator=to_camel, extra="ignore")
