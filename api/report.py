"""Batch sheet PDF: a real file the dyer can save and carry to the machine."""
from __future__ import annotations

from io import BytesIO

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import Field

from .auth import current_user
from .schema import ApiModel

router = APIRouter(prefix="/api/report", tags=["report"])


class BatchSheetDye(ApiModel):
    commercial_name: str
    pct_owf: float
    quantity_kg: float


class BatchSheetRequest(ApiModel):
    title: str = "Batch sheet"
    target_hex: str
    predicted_hex: str
    predicted_delta_e: float
    fabric_type: str
    fabric_gsm: float
    batch_kg: float
    salt_gL: float
    alkali_gL: float
    temperature_c: float
    time_min: float
    liquor_ratio: float
    dyes: list[BatchSheetDye] = Field(default_factory=list)
    note: str | None = None


@router.post("/batch-sheet")
def batch_sheet(body: BatchSheetRequest, user: dict = Depends(current_user)):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.pdfgen import canvas

    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = height - 22 * mm

    c.setFont("Helvetica-Bold", 16)
    c.drawString(20 * mm, y, body.title)
    y -= 8 * mm
    c.setFont("Helvetica", 9)
    c.drawString(20 * mm, y, f"Batch {body.batch_kg:g} kg · {body.fabric_type} · {body.fabric_gsm:g} g/m2")
    y -= 12 * mm

    # colour comparison: target beside predicted
    for label, hexv, x in (("Target", body.target_hex, 20 * mm), ("Predicted", body.predicted_hex, 80 * mm)):
        c.setFillColorRGB(0.95, 0.93, 0.91)
        c.rect(x, y - 18 * mm, 40 * mm, 18 * mm, stroke=1, fill=1)
        try:
            r = int(hexv[1:3], 16) / 255
            g = int(hexv[3:5], 16) / 255
            b = int(hexv[5:7], 16) / 255
            c.setFillColorRGB(r, g, b)
            c.rect(x, y - 18 * mm, 40 * mm, 18 * mm, stroke=0, fill=1)
        except Exception:
            pass
        c.setFillColorRGB(0, 0, 0)
        c.setFont("Helvetica-Bold", 9)
        c.drawString(x, y - 24 * mm, f"{label} {hexv.upper()}")
    c.setFont("Helvetica", 10)
    c.drawString(140 * mm, y - 6 * mm, f"Colour difference {body.predicted_delta_e:.2f}")
    c.setFont("Helvetica", 8)
    c.drawString(140 * mm, y - 11 * mm, "under 1 close match · 1-2 lab check · above 2 far off")
    y -= 34 * mm

    # recipe
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "Recipe")
    y -= 6 * mm
    c.setFont("Helvetica", 10)
    for d in body.dyes:
        c.drawString(24 * mm, y, f"{d.commercial_name}: {d.pct_owf:.2f} % owf  =  {d.quantity_kg:.3f} kg")
        y -= 6 * mm

    y -= 4 * mm
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "Dye bath")
    y -= 6 * mm
    c.setFont("Helvetica", 10)
    water = body.batch_kg * body.liquor_ratio
    for line in (
        f"Salt {body.salt_gL:g} g/L = {body.salt_gL * water / 1000:.2f} kg",
        f"Alkali {body.alkali_gL:g} g/L = {body.alkali_gL * water / 1000:.2f} kg",
        f"Liquor ratio 1:{body.liquor_ratio:g}  ({water:.0f} L)",
        f"Temperature {body.temperature_c:g} C, time {body.time_min:g} min",
    ):
        c.drawString(24 * mm, y, line)
        y -= 6 * mm

    if body.note:
        y -= 4 * mm
        c.setFont("Helvetica-Oblique", 9)
        c.drawString(20 * mm, y, body.note[:110])

    y -= 14 * mm
    c.setFont("Helvetica", 8)
    c.drawString(20 * mm, y, "Predicted with the Nasaq hybrid model. The figure is an expectation from a simulated process, not a guarantee; confirm with a lab dip.")

    c.showPage()
    c.save()
    pdf = buf.getvalue()
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="nasaq-batch-sheet.pdf"'})
