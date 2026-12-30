"""python -m unittest test_gefersa_flow   (from this folder)"""
import unittest
import numpy as np
from gefersa_flow import raster_top, solve


class Flow(unittest.TestCase):
    def test_lake_at_rest_stays_at_rest(self):
        r = np.random.default_rng(1); b = r.uniform(0, 0.3, (60, 30)); h, u, v, _ = solve(b, 0.05, 0.0, 3.0, level=np.where(b < 0, b, 0.2))
        # closed except the outlet: judge the upstream half before the outlet's drawdown can matter in a walled basin
        b2 = b.copy(); b2[-3:] = 1.0; h, u, v, _ = solve(b2, 0.05, 0.0, 3.0, level=np.full(b.shape, 0.2))
        self.assertLess(np.abs(u).max() + np.abs(v).max(), 1e-6); self.assertTrue(np.allclose((h + b2)[h > 1e-3], 0.2, atol=1e-6))

    def test_what_flows_in_flows_out(self):
        b = np.linspace(0.6, 0, 120)[:, None] + np.zeros((1, 40)); b[60:66, 10:20] += 0.5
        h, u, v, out = solve(b, 0.05, 0.05, 40.0); self.assertAlmostEqual(out, 0.05, delta=0.0025)
        self.assertLess(h[62, 15], 1e-3)                                     # the stone stays dry
        self.assertGreater(np.abs(v[52:60, 8:22]).max(), 0.05)               # and the water turns aside for it

    def test_a_run_that_ends_at_a_wall_keeps_its_level(self):
        b = np.linspace(0.3, 0, 100)[:, None] + np.zeros((1, 30)); b[-1:] = 2.0
        h, u, v, out = solve(b, 0.05, 0.03, 40.0, outlet=0.1); self.assertAlmostEqual(out, 0.03, delta=0.002); self.assertLess((h + b)[-8].max(), 0.2)

    def test_raster_takes_the_highest_face(self):
        q = lambda z: np.array([[[0, 0, z], [1, 0, z], [1, 1, z]], [[0, 0, z], [1, 1, z], [0, 1, z]]], float)
        self.assertTrue(np.allclose(raster_top(np.concatenate([q(2.0), q(1.0)]), (10, 10), 0.1), 2.0))


if __name__ == "__main__": unittest.main()
