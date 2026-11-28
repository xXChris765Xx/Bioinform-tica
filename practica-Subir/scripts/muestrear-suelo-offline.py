import json
import math
import sys
from contextlib import ExitStack

import rasterio


SOIL_RASTERS = {
    "ph": "https://s3.openlandmap.org/arco/ph.h2o_usda.4c1a2a_m_250m_b0cm_19500101_20171231_go_epsg.4326_v0.2.tif",
    "clayPct": "https://s3.opengeohub.org/global-soil/global_soil_props_v20250523/clay.tot_iso.11277.2020.wpct_m_120m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250523.tif",
    "sandPct": "https://s3.opengeohub.org/global-soil/global_soil_props_v20250523/sand.tot_iso.11277.2020.wpct_m_120m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250523.tif",
}


def read_value(dataset, longitude, latitude):
    sample = next(dataset.sample([(longitude, latitude)], masked=True))[0]
    if bool(getattr(sample, "mask", False)):
        return None
    value = float(sample)
    if not math.isfinite(value) or (dataset.nodata is not None and value == dataset.nodata):
        return None
    return value


def main():
    sites = json.load(sys.stdin)
    output = {}
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
        GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
    ):
        with ExitStack() as stack:
            datasets = {name: stack.enter_context(rasterio.open(url)) for name, url in SOIL_RASTERS.items()}
            for site in sites:
                lon = float(site["lon"])
                lat = float(site["lat"])
                raw_ph = read_value(datasets["ph"], lon, lat)
                raw_clay = read_value(datasets["clayPct"], lon, lat)
                raw_sand = read_value(datasets["sandPct"], lon, lat)
                output[site["key"]] = {
                    "ph": round(raw_ph / 10, 1) if raw_ph is not None else None,
                    "clayPct": round(raw_clay, 1) if raw_clay is not None else None,
                    "sandPct": round(raw_sand, 1) if raw_sand is not None else None,
                }
    json.dump(output, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
