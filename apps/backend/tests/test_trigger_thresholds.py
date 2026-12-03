from trigger_thresholds import parse_threshold, thresholds_for_items


class _Trig:
    def __init__(self, rows):
        self._rows = rows

    def get(self, **_kw):
        return self._rows


class _Zapi:
    def __init__(self, rows):
        self.trigger = _Trig(rows)


def test_parse_simple_modern_and_classic():
    assert parse_threshold("last(/web-01/system.cpu.load)>5", "system.cpu.load") == (">", 5.0)
    assert parse_threshold("avg(/h/vfs.fs.size[/,pused],5m)>=90.5", "vfs.fs.size[/,pused]") == (
        ">=",
        90.5,
    )
    assert parse_threshold("{web-01:system.cpu.load.last()}<2", "system.cpu.load") == ("<", 2.0)


def test_parse_rejects_anything_not_a_single_comparison():
    assert parse_threshold("last(/h/a)>5 and last(/h/b)>5", "a") is None
    assert parse_threshold("nodata(/h/a,5m)=1", "a") is None
    assert parse_threshold("last(/h/other)>5", "a") is None


def test_thresholds_skip_disabled_and_unmatched():
    rows = [
        {
            "status": "0",
            "priority": "4",
            "description": "High CPU",
            "expression": "last(/h/cpu)>90",
            "items": [{"itemid": "1", "key_": "cpu"}],
        },
        {
            "status": "1",
            "priority": "4",
            "description": "Disabled",
            "expression": "last(/h/cpu)>50",
            "items": [{"itemid": "1", "key_": "cpu"}],
        },
    ]
    out = thresholds_for_items(_Zapi(rows), ["1"])
    assert out == {"1": [{"value": 90.0, "operator": ">", "severity": 4, "name": "High CPU"}]}


def test_thresholds_without_zabbix_is_empty():
    assert thresholds_for_items(None, ["1"]) == {}
