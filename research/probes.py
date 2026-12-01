"""L1 logistic probes with question-grouped nested cross-validation (README gate, PRD 6.4).

Outer GroupKFold(10) by question id gives pooled out-of-fold AUROC; an inner GroupKFold(5) on each
outer training set chooses C. The permutation null reuses each outer fold's C and repeats the
best-layer selection per permutation, so the null includes layer selection.
"""

import warnings

import numpy as np
import scipy.sparse as sp
from joblib import Parallel, delayed
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import MaxAbsScaler, StandardScaler

from research.stats import bootstrap_auroc_ci

OUTER, INNER = 10, 5
C_GRID = (0.01, 0.03, 0.1, 0.3, 1.0, 3.0)
TOL, MAX_ITER = 1e-2, 300
N_PERM = 200
SEED = 0


def folds(groups, k: int) -> list:
    return list(GroupKFold(k).split(np.zeros(len(groups)), groups=groups))


def make_model(C: float, sparse: bool):
    # Sparse SAE features are scaled to [0, 1] (keeps sparsity); dense loci are standardized.
    # l1_ratio=1 is the L1 penalty; sklearn 1.8 deprecated penalty="l1" in its favor.
    clf = LogisticRegression(
        l1_ratio=1.0, solver="saga", C=C, tol=TOL, max_iter=MAX_ITER, random_state=SEED
    )
    return make_pipeline(MaxAbsScaler() if sparse else StandardScaler(), clf)


def oof_scores(X, y, splits, Cs) -> np.ndarray:
    scores = np.zeros(len(y))
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", ConvergenceWarning)
        for (train, test), C in zip(splits, Cs, strict=True):
            model = make_model(C, sp.issparse(X)).fit(X[train], y[train])
            scores[test] = model.predict_proba(X[test])[:, 1]
    return scores


def choose_C(X, y, groups) -> float:
    """C with the best pooled out-of-fold AUROC in an inner GroupKFold; ties go to the smaller C."""
    splits = folds(groups, INNER)
    best_c, best_auc = C_GRID[0], -1.0
    for C in C_GRID:
        auc = roc_auc_score(y, oof_scores(X, y, splits, [C] * INNER))
        if auc > best_auc:
            best_c, best_auc = C, auc
    return best_c


def nested_cv(X, y, groups) -> tuple[np.ndarray, list[float]]:
    splits = folds(groups, OUTER)
    Cs = Parallel(n_jobs=-1)(delayed(choose_C)(X[tr], y[tr], groups[tr]) for tr, _ in splits)
    return oof_scores(X, y, splits, Cs), Cs


def _perm_auc(X, y, splits, Cs) -> float:
    return roc_auc_score(y, oof_scores(X, y, splits, Cs))


def evaluate(Xs: dict, y, groups) -> dict:
    """Probe one locus at each layer. Xs maps layer -> (n, d) matrix, rows aligned with y."""
    y, groups = np.asarray(y), np.asarray(groups)
    perms = [np.random.default_rng(SEED + i).permutation(len(y)) for i in range(N_PERM)]
    splits = folds(groups, OUTER)
    rows, null = [], []
    for layer, X in Xs.items():
        oof, Cs = nested_cv(X, y, groups)
        auc = roc_auc_score(y, oof)
        lo, hi = bootstrap_auroc_ci(y, oof, groups)
        perm_aucs = Parallel(n_jobs=-1)(delayed(_perm_auc)(X, y[p], splits, Cs) for p in perms)
        null.append(perm_aucs)
        rows.append(
            {
                "layer": int(layer),
                "auroc": float(auc),
                "ci_low": lo,
                "ci_high": hi,
                "null_mean": float(np.mean(perm_aucs)),
                "null_sd": float(np.std(perm_aucs, ddof=1)),
                "Cs": Cs,
            }
        )
    best = max(rows, key=lambda r: r["auroc"])
    null_max = np.max(null, axis=0)  # best layer of each permutation
    return {
        "rows": rows,
        "best": best,
        "null_max_mean": float(null_max.mean()),
        "null_max_sd": float(null_max.std(ddof=1)),
    }


def fit_final(X, y, groups) -> dict:
    """Probe on all data with C from a GroupKFold(5) search; only features with nonzero weight."""
    y, groups = np.asarray(y), np.asarray(groups)
    C = choose_C(X, y, groups)
    sparse = sp.issparse(X)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", ConvergenceWarning)
        model = make_model(C, sparse).fit(X, y)
    scaler, clf = model[0], model[-1]
    idx = np.flatnonzero(clf.coef_[0])
    mean = np.zeros(len(idx)) if sparse else scaler.mean_[idx]
    scale = scaler.scale_[idx]
    return {
        "C": C,
        "features": idx.tolist(),
        "coef": clf.coef_[0, idx].tolist(),
        "intercept": float(clf.intercept_[0]),
        "mean": mean.tolist(),
        "scale": scale.tolist(),
    }
