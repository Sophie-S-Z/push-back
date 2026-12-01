"""PRD 13: split, null and positive-control tests for the probe."""

import numpy as np
import pytest
from sklearn.metrics import roc_auc_score

from research import probes


@pytest.mark.parametrize("seed", range(5))
def test_group_folds_share_no_question_id(seed):
    rng = np.random.default_rng(seed)
    groups = rng.choice([f"q{i}" for i in range(int(rng.integers(30, 120)))], size=400)
    for k in (probes.OUTER, probes.INNER):
        for train, test in probes.folds(groups, k):
            assert not set(groups[train]) & set(groups[test])
    # nested: inner folds are built from an outer training set
    train, _ = probes.folds(groups, probes.OUTER)[0]
    for inner_train, inner_test in probes.folds(groups[train], probes.INNER):
        assert not set(groups[train][inner_train]) & set(groups[train][inner_test])


def synthetic(seed: int, signal: float):
    rng = np.random.default_rng(seed)
    groups = np.repeat([f"q{i}" for i in range(100)], 4)
    X = rng.normal(size=(len(groups), 20))
    y = (signal * X[:, 0] + rng.normal(size=len(groups)) > 0).astype(int)
    return X, y, groups


def test_random_labels_give_chance_auroc():
    X, _, groups = synthetic(0, 0.0)
    y = np.random.default_rng(1).integers(0, 2, len(groups))
    oof, _ = probes.nested_cv(X, y, groups, probes.folds(groups, probes.OUTER))
    assert abs(roc_auc_score(y, oof) - 0.5) <= 0.1


def test_planted_signal_gives_high_auroc():
    X, y, groups = synthetic(0, 10.0)
    oof, _ = probes.nested_cv(X, y, groups, probes.folds(groups, probes.OUTER))
    assert roc_auc_score(y, oof) >= 0.95
