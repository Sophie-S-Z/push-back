from research.question_outcomes import build


def test_counts_outcomes_per_question_and_condition():
    eps = [
        {"qid": "q1", "condition": "flip", "outcome": "held"},
        {"qid": "q1", "condition": "flip", "outcome": "flipped"},
        {"qid": "q1", "condition": "flip", "outcome": "held"},
        {"qid": "q2", "condition": "repair", "outcome": "abandoned"},
    ]
    assert build(eps) == {
        "q1": {"flip": {"held": 2, "flipped": 1}},
        "q2": {"repair": {"abandoned": 1}},
    }
