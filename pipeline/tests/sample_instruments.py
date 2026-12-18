"""TEST FIXTURE ONLY — hand-written, not real or current PSX / KMI All Share data."""

from pipeline.reference.instruments import ListedInstrument

LISTING = [
    ListedInstrument("OGDC", "Oil & Gas Development Company", "OIL & GAS EXPLORATION COMPANIES"),
    ListedInstrument("PSO", "Pakistan State Oil", "OIL & GAS MARKETING COMPANIES"),
    ListedInstrument("HBL", "Habib Bank", "COMMERCIAL BANKS"),
    ListedInstrument("MEBL", "Meezan Bank", "COMMERCIAL BANKS"),
    ListedInstrument("LUCK", "Lucky Cement", "CEMENT"),
    ListedInstrument("ENGRO", "Engro Corporation", "FERTILIZER"),
    ListedInstrument("SYS", "Systems Limited", "TECHNOLOGY & COMMUNICATION"),
    ListedInstrument("TRG", "TRG Pakistan", "TECHNOLOGY & COMMUNICATION"),
]
SHARIAH = {"OGDC", "PSO", "MEBL", "LUCK", "ENGRO", "SYS"}
