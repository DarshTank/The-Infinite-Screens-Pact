from pact_agent.system import vlc_pids_in_tasklist


def test_parses_vlc_pids_from_tasklist_csv():
    out = (
        '"vlc.exe","1234","Console","1","85,120 K"\n'
        '"VLC.EXE","99","Console","1","1,000 K"\n'
        '"notepad.exe","5","Console","1","1 K"\n'
    )
    assert vlc_pids_in_tasklist(out) == [1234, 99]


def test_no_match_message_yields_nothing():
    assert (
        vlc_pids_in_tasklist("INFO: No tasks are running which match the specified criteria.") == []
    )
