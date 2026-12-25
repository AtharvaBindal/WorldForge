import json

from sqlalchemy.orm import Session

from app.models import AppPreference, Document, Folder, World
from app.schemas import compute_word_count


def seed_demo_world(db: Session) -> bool:
    """Seed one original demo universe ('Helios Drift') if the database is empty."""
    if db.query(World.id).count() > 0:
        return False

    world = World(
        name="Helios Drift",
        description=(
            "A sun-ringed archipelago of tethered orbital habitats, salvage guilds, "
            "and quiet cartographers charting the slowly cooling rim of a binary star."
        ),
        genre="Solar Sci-Fi",
        accent_color="cyan",
        settings_json=json.dumps({"entity_detection_preview": True, "auto_save_ms": 600}),
    )
    db.add(world)
    db.flush()

    f_atlas = Folder(world_id=world.id, name="Atlas", sort_order=0)
    f_cast = Folder(world_id=world.id, name="Characters", sort_order=1)
    f_factions = Folder(world_id=world.id, name="Factions", sort_order=2)
    f_archives = Folder(world_id=world.id, name="Archives", sort_order=3)
    db.add_all([f_atlas, f_cast, f_factions, f_archives])
    db.flush()

    f_stations = Folder(
        world_id=world.id,
        parent_folder_id=f_atlas.id,
        name="Orbital Stations",
        sort_order=0,
    )
    db.add(f_stations)
    db.flush()

    sample_docs = [
        {
            "folder_id": f_archives.id,
            "title": "The Helios Drift — Primer",
            "doc_type": "lore",
            "summary": "Core overview of the cooling binary system, tethered habitats, and salt-sail trade routes.",
            "body": (
                "# The Helios Drift\n\n"
                "Seven centuries after the Meridian Array fractured, human settlements survive "
                "along a warm orbital band known as the Drift. Rather than massive planet-bound "
                "empires, civilization thrives on counter-balanced station chains linked by carbon "
                "ribbon tethers and slow solar ferries.\n\n"
                "## Three Rules of the Ring\n"
                "- **Water is treaty currency.** Every docking charter lists cistern reserves first.\n"
                "- **Drift charts expire.** Tidal perturbations subtly shift tether lanes every season.\n"
                "- **No station burns dark.** Turning off beacon lanterns is treated as a distress act.\n\n"
                "## Key Themes\n"
                "Exploration, delicate logistics, quiet diplomacy, and rediscovering old Meridian relays "
                "hidden behind amber dust belts."
            ),
        },
        {
            "folder_id": f_cast.id,
            "title": "Nadia Solis",
            "doc_type": "character",
            "summary": "Chief tide-cartographer of Kestrel Dock who keeps an illegal pre-fracture astrolabe.",
            "body": (
                "# Nadia Solis\n\n"
                "**Role:** Chief Tide-Cartographer, Kestrel Dock\n"
                "**Origin:** Born aboard the ferry *Low Arc*\n\n"
                "Nadia maps subtle gravity eddies between outer habitats so freight rigs can slip "
                "through with minimal reaction mass. Calm under decompression alarms and notoriously "
                "impatient with committee debates, she secretly compares modern survey tables against "
                "a battered brass-and-glass astrolabe rescued from a sunken Meridian beacon.\n\n"
                "## Motivation\n"
                "She believes the Amber Veil hides a still-active drydock capable of rebuilding "
                "long-range mirrors before the inner star dims another percent."
            ),
        },
        {
            "folder_id": f_cast.id,
            "title": "Orin Vale",
            "doc_type": "character",
            "summary": "Retired salvage diver turned mediator for the Tether Keepers' Compact.",
            "body": (
                "# Orin Vale\n\n"
                "**Role:** Arbitrator & Former Hull-Diver\n"
                "**Affiliation:** Tether Keepers' Compact\n\n"
                "After losing two fingers sealing a punctured ice-barge, Orin traded welding arcs "
                "for ledger seals. Station captains trust him because he remembers the weight of a "
                "toolbelt and never signs a tariff without walking the gantry himself.\n\n"
                "## Connections\n"
                "- Mentored **Nadia Solis** during her first outer-ring survey.\n"
                "- Holds a fragile truce with **The Saltline Guild** over beacon maintenance fees."
            ),
        },
        {
            "folder_id": f_stations.id,
            "title": "Kestrel Dock",
            "doc_type": "location",
            "summary": "Three-spoke trading wheel hanging just above the sunlit cloud deck of the Amber Veil.",
            "body": (
                "# Kestrel Dock\n\n"
                "Built around a hollowed nickel spindle, Kestrel Dock rotates slowly to give its "
                "market rings gentle gravity while leaving the central hub weightless for cargo cranes.\n\n"
                "## Districts\n"
                "- **Lantern Ward:** Tea houses, beacon workshops, and chart brokers.\n"
                "- **Cistern Spine:** Armored water tanks guarded jointly by three guild stewards.\n"
                "- **High Spar:** Open-frame mooring booms where salt-sail haulers catch thermal winds.\n\n"
                "At perihelion, mirror shutters cast long amber stripes across the promenade — a sight "
                "dockworkers call the *gold tide*."
            ),
        },
        {
            "folder_id": f_stations.id,
            "title": "Glasshook Observatory",
            "doc_type": "location",
            "summary": "Abandoned relay spire slowly rotating at the edge of the Drift.",
            "body": (
                "# Glasshook Observatory\n\n"
                "Half-buried in static ice, Glasshook still emits a faint optical pulse every eleven "
                "hours. Salvage crews avoid it after two mapping drones returned with blank memory "
                "wafers and warm hull plates.\n\n"
                "Nadia's illicit astrolabe aligns directly with Glasshook's secondary shutter."
            ),
        },
        {
            "folder_id": f_factions.id,
            "title": "Tether Keepers' Compact",
            "doc_type": "faction",
            "summary": "Engineering cooperative charged with maintaining orbital cables and docking beacons.",
            "body": (
                "# Tether Keepers' Compact\n\n"
                "Neither army nor corporation, the Compact operates like a solemn guild of bridge "
                "inspectors suspended between worlds. Their copper-trimmed coats grant safe passage "
                "across disputed spokes.\n\n"
                "## Priorities\n"
                "1. Replace fatigued ribbon segments along the Eastern Arc.\n"
                "2. Standardize emergency beacon codes across all twelve charter stations.\n"
                "3. Keep salvage auctions from stripping historical Meridian pylons."
            ),
        },
        {
            "folder_id": f_factions.id,
            "title": "The Saltline Guild",
            "doc_type": "faction",
            "summary": "Merchant syndicate running solar-sail brine convoys between inner and outer rings.",
            "body": (
                "# The Saltline Guild\n\n"
                "Control of reflective sailcloth and purified mineral brine made the Saltline Guild "
                "wealthy without ever owning a permanent dock. They prefer flexible charters, rotating "
                "commodore councils, and swift rumors."
            ),
        },
        {
            "folder_id": f_archives.id,
            "title": "Session Notes — Phase 1 Sandbox",
            "doc_type": "note",
            "summary": "Scratchpad demonstrating auto-save, split-pane editing, and instant search.",
            "body": (
                "Try opening **Kestrel Dock** and **Nadia Solis** side by side using the Split Pane "
                "button in the top bar (or press Ctrl+\\).\n\n"
                "Edit anything here: WorldForge auto-saves to SQLite and displays an explicit "
                "Saved / Saving… / Error indicator right in the toolbar.\n\n"
                "Ideas to explore later:\n"
                "- What actually powers Glasshook's eleven-hour pulse?\n"
                "- Which rival broker wants Nadia's Meridian astrolabe?\n"
                "- Add a folder for Ships & Ferries inside Atlas."
            ),
        },
    ]

    for idx, entry in enumerate(sample_docs):
        content = {"body": entry["body"]}
        doc = Document(
            world_id=world.id,
            folder_id=entry["folder_id"],
            title=entry["title"],
            doc_type=entry["doc_type"],
            summary=entry["summary"],
            content_json=json.dumps(content),
            word_count=compute_word_count(f"{entry['summary']} {entry['body']}"),
            sort_order=idx,
        )
        db.add(doc)

    # Default global UI preferences
    db.add(
        AppPreference(
            world_id=None,
            key="ui_settings",
            value_json=json.dumps(
                {
                    "font_scale": "md",
                    "editor_width": "comfortable",
                    "sidebar_compact": False,
                    "accent_override": None,
                    "entity_detection_preview": True,
                }
            ),
        )
    )
    db.commit()
    return True
