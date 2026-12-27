import json


def load_loans(path):
    with open(path) as f:
        return json.load(f)


def calc(l, d, m):
    # l is the loan, d is days, m is member
    if l["returned"] == False:
        if d > 0:
            if m["type"] == "child":
                return 0
            else:
                x = d * 0.2
                if x > 10:
                    return 10
                else:
                    return x
        else:
            return 0
    else:
        return 0


# def old_calc(l, d):
#     return d * 0.5
