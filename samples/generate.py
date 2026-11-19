"""Build the synthetic sample using Python 3 and ImageMagick."""
import hashlib
import json
import subprocess
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def rasterize(svg):
    return subprocess.run(
        ["magick", "svg:-", "-strip", "PNG24:-"],
        input=svg.encode(), check=True, capture_output=True,
    ).stdout


def panorama(sky, ridge, label, offset):
    return rasterize(f"""<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="1024" viewBox="0 0 2048 1024">
    <rect width="2048" height="1024" fill="{sky}"/>
    <rect y="407" width="2048" height="115" fill="#eccca5" fill-opacity=".22"/>
    <circle cx="{offset}" cy="369" r="48" fill="#fff3c6"/>
    <path d="M0 580 150 466 267 534 415 414 602 524 765 481 960 557 1140 458 1300 510 1480 419 1665 524 1860 475 2048 580V730H0Z" fill="{ridge}"/>
    <path d="M0 597Q256 520 512 597T1024 597 1536 597 2048 597V1024H0Z" fill="#35554f"/>
    <path d="M0 762Q256 689 512 762T1024 762 1536 762 2048 762" fill="none" stroke="#acc7a5" stroke-opacity=".4" stroke-width="5"/>
    <rect x="839" y="495" width="370" height="64" rx="14" fill="#182d32"/>
    <text x="1024" y="536" fill="#fff3c6" font-family="sans-serif" font-size="32" text-anchor="middle">{label}</text>
    </svg>""")


assets = {}
files = {}


def asset(key, kind, name, width, height, data):
    path = f"assets/{key}.png"
    files[path] = data
    assets[key] = dict(
        id=key, kind=kind, name=name, path=path, mime="image/png",
        size=len(data), sha256=hashlib.sha256(data).hexdigest(), width=width, height=height,
    )


locations = [
    ("lookout", "West Lookout", 0.25, "#31677e", "#426671", 470),
    ("ridge", "East Ridge", 0.75, "#655e8a", "#59597c", 1550),
]
scenes = []
for key, name, x, sky, ridge, sun in locations:
    preview = f"{key}-preview"
    asset(preview, "preview", name, 2048, 1024, panorama(sky, ridge, name, sun))
    scenes.append(dict(
        id=key, name=name, assetId=preview, previewAssetId=preview, width=2048, height=1024,
        levelId="trail", position={"x": x, "y": .5}, tiles=[], included=True,
        defaultView={"yaw": 0, "pitch": 0, "zoom": 0}, alignmentReviewed=True,
    ))

asset("trail-map", "map", "Ridge Trail map", 800, 400, rasterize("""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400">
  <rect width="800" height="400" fill="#e7e6d3"/>
  <path d="M0 90Q200 140 400 55T800 60M0 140Q200 190 400 105T800 110M0 275Q200 225 400 315T800 310M0 320Q200 270 400 360T800 355" fill="none" stroke="#bdc9a9" stroke-width="4"/>
  <path d="M200 200Q300 120 400 200T600 200" fill="none" stroke="#45665e" stroke-width="5" stroke-dasharray="9 7"/>
  <text x="400" y="54" text-anchor="middle" fill="#264540" font-family="sans-serif" font-size="26">Ridge Trail</text>
</svg>"""))

project = dict(
    schemaVersion=5, kind="tour", id="ridge-trail", name="Ridge Trail",
    clientName="", description="A synthetic two-stop trail for testing the viewer.",
    createdAt="2026-01-01T00:00:00.000Z", updatedAt="2026-01-01T00:00:00.000Z",
    revision=0, archived=False, levels=[dict(id="trail", name="Ridge Trail", mapAssetId="trail-map", showMapSimulationNotice=False)],
    scenes=scenes, assets=assets, route=dict(sceneIds=["lookout", "ridge"]),
    links=[
        dict(id="to-ridge", fromSceneId="lookout", toSceneId="ridge", yaw=.3, pitch=0, label="East Ridge"),
        dict(id="to-lookout", fromSceneId="ridge", toSceneId="lookout", yaw=-.3, pitch=0, label="West Lookout"),
    ],
    presentation=dict(startSceneId="lookout", mode="combined", frame="fit", brandName="", mapLayout="sidebar"),
)
manifest = dict(format="360cnerdai", version=5, project=project)
with ZipFile(Path(__file__).with_name("sample.360cnerdai"), "w") as archive:
    for path, data in {"manifest.json": json.dumps(manifest, indent=2), **files}.items():
        entry = ZipInfo(path, (2026, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
