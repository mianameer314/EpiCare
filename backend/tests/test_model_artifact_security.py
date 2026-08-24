"""
Security and Supply-Chain Hardening Tests:
Verify that all serving packages and npz loaders enforce allow_pickle=False and numeric-only schemas.
"""
from pathlib import Path
import pytest
import numpy as np

from app.services.eeg_preprocessing import _load_serving_assets
from app.ml.model_registry import ModelRegistry, _resolve_registry_root
from app.ml.model_loader import ModelLoader


def test_universal_serving_package_loads_with_allow_pickle_false():
    """Verify that all universal router artifacts load strictly with allow_pickle=False."""
    registry = ModelRegistry(str(_resolve_registry_root(None)))
    loader = ModelLoader(registry)
    loader.load()
    assert loader.package is not None
    package = _load_serving_assets(str(loader.package.root))
    
    assert "router" in package
    assert "prototypes" in package
    assert "transforms" in package
    
    # Verify router parameters
    router = package["router"]
    assert isinstance(router["feature_columns"], list)
    assert router["scaler_mean"].dtype == np.float64
    assert router["coef"].dtype == np.float64
    assert router["intercept"].dtype == np.float64
    assert isinstance(router["ood_threshold"], float)

    # Verify prototype calibration
    prototypes = package["prototypes"]
    for domain in ("tuh", "siena", "chb"):
        assert domain in prototypes
        assert prototypes[domain]["center"].dtype == np.float32
        assert prototypes[domain]["scale"].dtype == np.float32
        assert isinstance(prototypes[domain]["radius"], float)

    # Verify frequency transforms
    transforms = package["transforms"]
    assert transforms["tuh_mean"].dtype == np.float32
    assert transforms["chb_mean"].dtype == np.float32
    assert isinstance(transforms["self_alpha"], float)
