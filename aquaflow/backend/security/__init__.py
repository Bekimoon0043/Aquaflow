"""
security — the IT-security boundary of the AquaFlow backend.

Kept separate from ``safety/`` on purpose: ``safety`` is the *physical* safety
kernel (interlocks, E-stop, permits); ``security`` decides *who may talk to the
API at all* (request origin, host header, optional API token) and how
client-supplied file names are made safe. Neither package depends on the other.
"""
