from evals.run_evals import load_cases, run_recorded


def test_cases_load_with_unique_ids() -> None:
    cases = load_cases()
    assert len(cases) >= 50
    assert len({c["id"] for c in cases}) == len(cases)


def test_recorded_outputs_pass_and_bad_outputs_are_caught() -> None:
    cases = load_cases()
    assert sum("bad_output" in c for c in cases) >= 20
    assert run_recorded(cases) == []
