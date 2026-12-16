"""Fruit & ripeness baseline classifier with labelled shelf-life estimates (CV-7).

Honesty note: no real labelled fruit photo dataset is committed in this public
repository. This baseline uses HSV color/dark-spot heuristics and caps its
confidence at 0.82 (< 0.85 threshold) so a human ALWAYS confirms before queueing.
A trained PyTorch/ONNX model (using the laptop RTX 5050 GPU) can plug into the
`FruitRipenessModel` protocol in CV-9 without changing any API contract.

Decision CV-D15: ripeness-based shelf life is ALWAYS a labelled estimate and
never overwrites a real `batches.expiry_date`.
"""

from datetime import UTC, date, datetime, timedelta
from typing import Literal, Protocol

import cv2
import numpy as np
from pydantic import BaseModel, Field

from app.barcode import DEFAULT_MAX_UPLOAD_BYTES, validate_image_upload
from app.errors import CvServiceError

FruitLabel = Literal["banana", "apple", "tomato", "mango", "orange", "unknown"]
RipenessLabel = Literal["unripe", "ripe", "overripe", "spoiled", "unknown"]

SUPPORTED_FRUITS: tuple[str, ...] = ("banana", "apple", "tomato", "mango", "orange")
MAX_HEURISTIC_CONFIDENCE = 0.82  # Always < 0.85 review threshold

# Ambient/warehouse shelf-life estimates (days) — clearly labelled as estimates!
SHELF_LIFE_ESTIMATE_DAYS: dict[str, dict[str, int]] = {
    "banana": {"unripe": 5, "ripe": 2, "overripe": 1, "spoiled": 0},
    "apple": {"unripe": 14, "ripe": 7, "overripe": 2, "spoiled": 0},
    "tomato": {"unripe": 6, "ripe": 3, "overripe": 1, "spoiled": 0},
    "mango": {"unripe": 5, "ripe": 3, "overripe": 1, "spoiled": 0},
    "orange": {"unripe": 12, "ripe": 7, "overripe": 2, "spoiled": 0},
}

ESTIMATE_NOTICE = (
    "Estimated shelf life from ripeness baseline heuristic — never overwrites a real batch expiry."
)


class FruitRipenessResult(BaseModel):
    """Structured fruit & ripeness suggestion with labelled shelf-life estimate."""

    fruit: FruitLabel
    ripeness: RipenessLabel
    fruit_confidence: float = Field(ge=0.0, le=1.0)
    ripeness_confidence: float = Field(ge=0.0, le=1.0)
    estimated_shelf_life_days: int | None = None
    estimated_expiry_date: date | None = None
    is_estimate: Literal[True] = True
    estimate_notice: str = ESTIMATE_NOTICE
    model_name: str
    field_confidences: dict[str, float]


class FruitRipenessModel(Protocol):
    """Pluggable interface for baseline heuristic or future GPU neural models."""

    def predict(
        self,
        image: np.ndarray,
        *,
        fruit_hint: str | None = None,
        today: date | None = None,
    ) -> FruitRipenessResult:
        """Classify fruit + ripeness from a BGR OpenCV image."""
        ...


class HeuristicFruitRipenessModel:
    """HSV color/spot baseline classifier (CPU-fast, honest capped confidence)."""

    model_name = "hsv_baseline_heuristic"

    def predict(
        self,
        image: np.ndarray,
        *,
        fruit_hint: str | None = None,
        today: date | None = None,
    ) -> FruitRipenessResult:
        hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
        h_chan = hsv[:, :, 0]
        s_chan = hsv[:, :, 1]
        v_chan = hsv[:, :, 2]

        # Exclude near-white / grey background pixels
        fg_mask = (s_chan >= 45) | (v_chan <= 65)
        fg_count = int(np.count_nonzero(fg_mask))
        total_count = int(h_chan.size)

        if fg_count < max(50, int(total_count * 0.03)):
            return FruitRipenessResult(
                fruit="unknown",
                ripeness="unknown",
                fruit_confidence=0.0,
                ripeness_confidence=0.0,
                model_name=self.model_name,
                field_confidences={"fruit": 0.0, "ripeness": 0.0, "shelf_life_estimate": 0.0},
            )

        fh = h_chan[fg_mask]
        fs = s_chan[fg_mask]
        fv = v_chan[fg_mask]

        # OpenCV hue ranges [0, 179]
        green_ratio = float(np.mean((fh >= 35) & (fh <= 85) & (fv > 60)))
        yellow_ratio = float(np.mean((fh >= 20) & (fh < 35) & (fv > 90)))
        orange_ratio = float(np.mean((fh >= 10) & (fh < 20) & (fv > 90)))
        red_ratio = float(np.mean(((fh < 10) | (fh >= 165)) & (fv > 60)))
        dark_spot_ratio = float(np.mean(fv < 65))
        brown_ratio = float(np.mean((fh >= 5) & (fh <= 25) & (fv >= 40) & (fv <= 125) & (fs >= 50)))

        hint_norm = (fruit_hint or "").strip().lower()
        fruit: FruitLabel
        fruit_conf: float
        if hint_norm in SUPPORTED_FRUITS:
            fruit = hint_norm  # type: ignore[assignment]
            fruit_conf = MAX_HEURISTIC_CONFIDENCE
        elif red_ratio >= 0.45:
            fruit = "tomato"
            fruit_conf = round(min(MAX_HEURISTIC_CONFIDENCE, 0.55 + red_ratio * 0.25), 4)
        elif orange_ratio >= 0.45:
            fruit = "orange"
            fruit_conf = round(min(MAX_HEURISTIC_CONFIDENCE, 0.55 + orange_ratio * 0.25), 4)
        elif yellow_ratio >= 0.40:
            fruit = "banana"
            fruit_conf = round(min(MAX_HEURISTIC_CONFIDENCE, 0.52 + yellow_ratio * 0.25), 4)
        elif green_ratio >= 0.40:
            fruit = "mango"
            fruit_conf = 0.52
        else:
            fruit = "unknown"
            fruit_conf = 0.35

        # Ripeness heuristic from dark/brown spots + color progression
        if dark_spot_ratio >= 0.28:
            ripeness: RipenessLabel = "spoiled"
            rip_conf = round(min(MAX_HEURISTIC_CONFIDENCE, 0.58 + dark_spot_ratio * 0.3), 4)
        elif brown_ratio >= 0.35 or dark_spot_ratio >= 0.14:
            ripeness = "overripe"
            rip_conf = round(
                min(MAX_HEURISTIC_CONFIDENCE, 0.55 + (brown_ratio + dark_spot_ratio) * 0.25), 4
            )
        elif green_ratio >= 0.45:
            ripeness = "unripe"
            rip_conf = round(min(MAX_HEURISTIC_CONFIDENCE, 0.55 + green_ratio * 0.25), 4)
        elif max(yellow_ratio, orange_ratio, red_ratio) >= 0.35:
            ripeness = "ripe"
            rip_conf = round(
                min(
                    MAX_HEURISTIC_CONFIDENCE,
                    0.55 + max(yellow_ratio, orange_ratio, red_ratio) * 0.25,
                ),
                4,
            )
        else:
            ripeness = "unknown"
            rip_conf = 0.35

        est_days: int | None = None
        est_expiry: date | None = None
        if fruit in SHELF_LIFE_ESTIMATE_DAYS and ripeness in SHELF_LIFE_ESTIMATE_DAYS[fruit]:
            est_days = SHELF_LIFE_ESTIMATE_DAYS[fruit][ripeness]
            ref_today = today or datetime.now(UTC).date()
            est_expiry = ref_today + timedelta(days=est_days)

        est_conf = round(min(fruit_conf, rip_conf, 0.70), 4) if est_days is not None else 0.0
        return FruitRipenessResult(
            fruit=fruit,
            ripeness=ripeness,
            fruit_confidence=fruit_conf,
            ripeness_confidence=rip_conf,
            estimated_shelf_life_days=est_days,
            estimated_expiry_date=est_expiry,
            model_name=self.model_name,
            field_confidences={
                "fruit": fruit_conf,
                "ripeness": rip_conf,
                "shelf_life_estimate": est_conf,
            },
        )


def classify_fruit_bytes(
    data: bytes,
    content_type: str | None,
    model: FruitRipenessModel,
    *,
    fruit_hint: str | None = None,
    today: date | None = None,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> FruitRipenessResult:
    """Validate uploaded fruit image bytes and run the ripeness classifier."""
    validate_image_upload(content_type, data, max_bytes=max_bytes)
    buffer = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise CvServiceError(
            "validation",
            "Could not decode fruit image bytes.",
            status_code=400,
        )
    return model.predict(image, fruit_hint=fruit_hint, today=today)
