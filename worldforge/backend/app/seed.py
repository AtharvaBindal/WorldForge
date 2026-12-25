import json

from sqlalchemy.orm import Session

from app.models import (
    AppPreference,
    CardLink,
    Document,
    Folder,
    MapMarker,
    Timeline,
    TimelineEvent,
    World,
    WorldMap,
    WorldToolRecord,
)
from app.routers.entity_types import seed_world_types
from app.routers.links import seed_world_templates
from app.schemas import compute_word_count


def seed_rich_extras(world: World, db: Session):
    """Idempotently add sample types, templates, links, timeline, map & tool records for Helios Drift."""
    seed_world_types(world.id, db)
    seed_world_templates(world.id, db)

    docs = {d.title: d for d in db.query(Document).filter(Document.world_id == world.id).all()}
    nadia = docs.get("Nadia Solis")
    orin = docs.get("Orin Vale")
    kestrel = docs.get("Kestrel Dock")
    glasshook = docs.get("Glasshook Observatory")
    compact = docs.get("Tether Keepers' Compact")
    saltline = docs.get("The Saltline Guild")

    if db.query(CardLink.id).filter(CardLink.world_id == world.id).count() == 0 and nadia and orin and kestrel and glasshook and compact and saltline:
        db.add_all(
            [
                CardLink(world_id=world.id, source_doc_id=nadia.id, target_doc_id=kestrel.id, relation_label="stationed at", kind="relation", since_year=412),
                CardLink(world_id=world.id, source_doc_id=nadia.id, target_doc_id=glasshook.id, relation_label="investigates", kind="relation", since_year=418),
                CardLink(world_id=world.id, source_doc_id=orin.id, target_doc_id=nadia.id, relation_label="mentored", kind="family", since_year=405),
                CardLink(world_id=world.id, source_doc_id=orin.id, target_doc_id=compact.id, relation_label="arbitrator for", kind="relation", since_year=398),
                CardLink(world_id=world.id, source_doc_id=compact.id, target_doc_id=saltline.id, relation_label="fragile truce", kind="relation", since_year=410, until_year=425),
                CardLink(world_id=world.id, source_doc_id=kestrel.id, target_doc_id=saltline.id, relation_label="trade hub for", kind="relation", since_year=360),
            ]
        )
        db.commit()

    if db.query(Timeline.id).filter(Timeline.world_id == world.id).count() == 0:
        tl = Timeline(
            world_id=world.id,
            name="Drift Chronology",
            description="Key eras and turning points after the Meridian Array fractured.",
            calendar_json=json.dumps({
                "unit": "Year",
                "era_prefix": "AF",
                "months": ["Perihelion", "Amber", "Slack", "Frost", "Lantern", "Aphelion"],
            }),
        )
        db.add(tl)
        db.flush()
        e1 = TimelineEvent(
            timeline_id=tl.id,
            title="Age of Tethered Rings",
            kind="era",
            start_year=1,
            end_year=420,
            color="#06b6d4",
            summary="Civilization stabilizes around carbon-ribbon orbital arcs.",
        )
        e2 = TimelineEvent(
            timeline_id=tl.id,
            title="Charter of Kestrel Dock",
            kind="event",
            start_year=360,
            month_label="Amber",
            day_num=14,
            color="#10b981",
            summary="Three guilds sign the first cistern-water docking charter.",
            linked_doc_ids_json=json.dumps([kestrel.id] if kestrel else []),
        )
        db.add_all([e1, e2])
        db.flush()
        e3 = TimelineEvent(
            timeline_id=tl.id,
            title="First Glasshook Pulse Logged",
            kind="event",
            start_year=418,
            month_label="Lantern",
            day_num=3,
            color="#f59e0b",
            summary="Nadia Solis records an eleven-hour optical beacon from the ruined spire.",
            linked_doc_ids_json=json.dumps([d.id for d in (nadia, glasshook) if d]),
            caused_by_event_id=e2.id,
        )
        db.add(e3)
        db.commit()

    if db.query(WorldMap.id).filter(WorldMap.world_id == world.id).count() == 0:
        wm = WorldMap(
            world_id=world.id,
            name="Helios Orbital Ring",
            description="Interactive orbital chart linking active docks, trade corridors, and relay ruins.",
            theme="orbital",
            scale_km_per_100=180.0,
            layers_json=json.dumps(["Settlements", "Routes", "Hazards"]),
            version_year=420,
        )
        db.add(wm)
        db.flush()
        db.add_all(
            [
                MapMarker(map_id=wm.id, label="Kestrel Dock", x=34, y=46, layer="Settlements", icon_kind="station", color="#10b981", notes="Three-spoke trading wheel.", linked_doc_id=kestrel.id if kestrel else None, year_from=360),
                MapMarker(map_id=wm.id, label="Glasshook Observatory", x=74, y=28, layer="Hazards", icon_kind="hazard", color="#f59e0b", notes="Abandoned relay spire; eleven-hour pulse.", linked_doc_id=glasshook.id if glasshook else None, year_from=120),
                MapMarker(map_id=wm.id, label="Amber Veil Crossing", x=55, y=62, layer="Routes", icon_kind="route", color="#06b6d4", notes="Seasonal salt-sail corridor.", year_from=280),
            ]
        )
        db.commit()

    if db.query(WorldToolRecord.id).filter(WorldToolRecord.world_id == world.id).count() == 0:
        db.add_all(
            [
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="story",
                    title="Chapter 1: Lanterns After Curfew",
                    data_json=json.dumps({
                        "status": "Draft",
                        "pov": "Nadia Solis",
                        "body": "When Kestrel Dock dimmed its lower ring for mirror maintenance, Nadia climbed the High Spar with her brass astrolabe wrapped in sailcloth.",
                    }),
                    linked_doc_id=nadia.id if nadia else None,
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="dialogue",
                    title="Gantry Briefing — Nadia & Orin",
                    data_json=json.dumps({
                        "lines": [
                            {"speaker": "Orin Vale", "text": "You're flying outside the chartered ribbon again."},
                            {"speaker": "Nadia Solis", "text": "Glasshook pulsed eleven minutes early. Tell me the charter covers that."},
                        ]
                    }),
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="dictionary",
                    title="Velkhar",
                    data_json=json.dumps({
                        "pronunciation": "VEL-kar",
                        "part_of_speech": "noun",
                        "meaning": "The brief golden haze when orbital mirrors angle across a dock.",
                        "example": "Wait for velkhar before casting the tow lines.",
                        "language": "Ring Cant",
                    }),
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="todo",
                    title="Outline Glasshook's interior deck plan",
                    data_json=json.dumps({"done": False, "priority": "High"}),
                    linked_doc_id=glasshook.id if glasshook else None,
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="plot_thread",
                    title="Who maintains Glasshook's beacon?",
                    data_json=json.dumps({"status": "Open", "stakes": "High", "notes": "Tied to Nadia's illicit astrolabe."}),
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="knowledge",
                    title="Meridian astrolabe aligns with Glasshook",
                    data_json=json.dumps({"knows": ["Nadia Solis"], "suspects": ["Orin Vale"], "unaware": ["The Saltline Guild"]}),
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="retcon",
                    title="Changed tether travel time from 2 days to 6 hours",
                    data_json=json.dumps({"date": "Year 420 AF", "reason": "Keeps Kestrel–Glasshook tension tighter."}),
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="tree",
                    title="Kestrel Compact Chain of Command",
                    data_json=json.dumps({
                        "variant": "Main",
                        "nodes": [
                            {"id": "n1", "label": "Orin Vale", "role": "Chief Arbitrator", "x": 220, "y": 40, "doc_id": orin.id if orin else ""},
                            {"id": "n2", "label": "Nadia Solis", "role": "Tide-Cartographer", "x": 220, "y": 150, "doc_id": nadia.id if nadia else ""},
                        ],
                        "edges": [{"id": "e1", "from": "n1", "to": "n2", "label": "Mentor"}],
                    }),
                ),
                WorldToolRecord(
                    world_id=world.id,
                    tool_kind="canvas",
                    title="Amber Veil Moodboard",
                    data_json=json.dumps({
                        "notes": [
                            {"id": "c1", "text": "Brass astrolabe motifs", "x": 80, "y": 70, "color": "#f59e0b"},
                            {"id": "c2", "text": "Amber stripes across Kestrel promenade", "x": 320, "y": 120, "color": "#06b6d4"},
                        ],
                        "strokes": [],
                    }),
                ),
            ]
        )
        db.commit()


def seed_demo_world(db: Session) -> bool:
    """Seed one original demo universe ('Helios Drift') if the database is empty."""
    existing_world = db.query(World).first()
    if existing_world is not None:
        seed_rich_extras(existing_world, db)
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
            "tags": ["primer", "setting"],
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
            "aliases": ["Chart-Keeper Solis"],
            "tags": ["protagonist", "cartographer"],
            "properties": [
                {"id": "role", "name": "Role", "prop_type": "text", "value": "Chief Tide-Cartographer", "options": []},
                {"id": "status", "name": "Status", "prop_type": "choice", "value": "Alive", "options": ["Alive", "Deceased", "Missing"]},
            ],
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
            "aliases": ["Copper-Hand"],
            "tags": ["mentor", "compact"],
            "properties": [
                {"id": "role", "name": "Role", "prop_type": "text", "value": "Arbitrator", "options": []},
                {"id": "status", "name": "Status", "prop_type": "choice", "value": "Alive", "options": ["Alive", "Deceased", "Missing"]},
            ],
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
            "subtype": "Station",
            "tags": ["hub", "trade"],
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
            "subtype": "Outpost",
            "tags": ["mystery", "ruin"],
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
            "subtype": "Organization",
            "tags": ["engineers", "peacekeepers"],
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
            "subtype": "Syndicate",
            "tags": ["merchants", "convoys"],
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
            "tags": ["sandbox"],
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
            subtype=entry.get("subtype", ""),
            summary=entry["summary"],
            aliases_json=json.dumps(entry.get("aliases", [])),
            tags_json=json.dumps(entry.get("tags", [])),
            properties_json=json.dumps(entry.get("properties", [])),
            content_json=json.dumps(content),
            word_count=compute_word_count(f"{entry['summary']} {entry['body']}"),
            sort_order=idx,
        )
        db.add(doc)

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
    seed_rich_extras(world, db)
    return True
