"""Static, honest description of the model's scope. Served by GET /api/model/info."""

LIMITATIONS = [
    {"title": "Synthetic process effects",
     "body": "Yellow / Red / Blue dye spectra are calibrated on 15 real PolyU measurements (Levafix CA on cotton) and "
             "validated on 3 real equal-part mixtures (mean dE00 2.2, n = 3). The effect of salt, alkali, temperature, time "
             "and liquor ratio, and every metric on this page, come from SYNTHETIC data and are not laboratory accuracy."},
    {"title": "Substrate scope",
     "body": "One substrate only: 100% cotton with reactive dyes. Other fibres, blends or finishes are out of scope."},
    {"title": "Three-dye trichromat",
     "body": "Recipes use the Yellow / Red / Blue trichromat only. Shades outside the gamut of these three dyes "
             "(bright turquoise, fluorescent, very saturated violet) may be unreachable."},
    {"title": "Process window",
     "body": "Predictions outside the training ranges shown on this page are extrapolations and are less reliable."},
    {"title": "Dark & neutral shades",
     "body": "Greys and dark shades are very sensitive to small balance shifts. Always confirm with a lab dip."},
    {"title": "Single illuminant",
     "body": "Optimization uses D65 / 10° only. Metamerism under other illuminants is not evaluated."},
    {"title": "Cost estimate",
     "body": "Cost covers dyes, salt and alkali only (from the prices on the Dyes & Prices page). "
             "Water, energy, labour and reprocessing are not included."},
]
