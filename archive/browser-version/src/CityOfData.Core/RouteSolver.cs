using System;
using System.Collections.Generic;
using System.Linq;

namespace CityOfData.Core
{
    public readonly struct Point2
    {
        public double X { get; }
        public double Y { get; }
        public Point2(double x, double y) { X = x; Y = y; }
        public double DistanceTo(Point2 o) => Math.Sqrt((X - o.X) * (X - o.X) + (Y - o.Y) * (Y - o.Y));
    }

    public sealed class RouteGrade
    {
        public double PlayerLength { get; }
        public double OptimalLength { get; }
        /// <summary>1.0 = matches the optimum. Always &gt;= 1 (within float tolerance).</summary>
        public double Ratio => PlayerLength / OptimalLength;
        public bool Passed { get; }
        public RouteGrade(double player, double optimal, bool passed) { PlayerLength = player; OptimalLength = optimal; Passed = passed; }
    }

    /// <summary>
    /// Closed-tour routing: depot (index 0) -> every stop exactly once -> back to depot.
    /// This is the real algorithm behind the "Dabbawala Delivery" mission, not a scripted outcome:
    /// the player's route is graded against a computed optimum, and the heuristics are exposed
    /// so the debrief can show "nearest neighbour vs 2-opt vs optimal" honestly.
    /// </summary>
    public sealed class RouteSolver
    {
        public const int MaxExactNodes = 10;
        private readonly Point2[] _pts;

        public RouteSolver(IReadOnlyList<Point2> points)
        {
            if (points.Count < 2) throw new ArgumentException("need a depot and at least one stop");
            _pts = points.ToArray();
        }

        public int Count => _pts.Length;

        public double TourLength(IReadOnlyList<int> order)
        {
            ValidateOrder(order);
            double len = _pts[0].DistanceTo(_pts[order[0]]);
            for (int i = 0; i + 1 < order.Count; i++) len += _pts[order[i]].DistanceTo(_pts[order[i + 1]]);
            return len + _pts[order[order.Count - 1]].DistanceTo(_pts[0]);
        }

        /// <summary>Order is the sequence of stops (indices 1..N-1), excluding the depot.</summary>
        public void ValidateOrder(IReadOnlyList<int> order)
        {
            if (order.Count != _pts.Length - 1) throw new ArgumentException($"route must visit exactly {_pts.Length - 1} stops");
            var seen = new HashSet<int>();
            foreach (var s in order)
            {
                if (s < 1 || s >= _pts.Length) throw new ArgumentException($"stop {s} out of range (depot is 0 and not part of the order)");
                if (!seen.Add(s)) throw new ArgumentException($"stop {s} visited twice");
            }
        }

        public List<int> NearestNeighbor()
        {
            var left = Enumerable.Range(1, _pts.Length - 1).ToList();
            var order = new List<int>();
            int cur = 0;
            while (left.Count > 0)
            {
                // tie-break on index for determinism
                int next = left.OrderBy(i => _pts[cur].DistanceTo(_pts[i])).ThenBy(i => i).First();
                order.Add(next); left.Remove(next); cur = next;
            }
            return order;
        }

        /// <summary>2-opt local search: repeatedly reverse a segment while that shortens the tour.</summary>
        public List<int> TwoOpt(IReadOnlyList<int> start)
        {
            ValidateOrder(start);
            var best = start.ToList();
            double bestLen = TourLength(best);
            bool improved = true;
            while (improved)
            {
                improved = false;
                for (int i = 0; i < best.Count - 1; i++)
                    for (int j = i + 1; j < best.Count; j++)
                    {
                        var cand = best.ToList();
                        cand.Reverse(i, j - i + 1);
                        double len = TourLength(cand);
                        if (len + 1e-9 < bestLen) { best = cand; bestLen = len; improved = true; }
                    }
            }
            return best;
        }

        /// <summary>Exact optimum by exhaustive search. Only for small instances; throws otherwise.</summary>
        public List<int> Optimal()
        {
            int n = _pts.Length - 1;
            if (_pts.Length > MaxExactNodes) throw new InvalidOperationException($"exact search limited to {MaxExactNodes} nodes including depot");
            var stops = Enumerable.Range(1, n).ToArray();
            double bestLen = double.MaxValue; int[] best = stops.ToArray();
            Permute(stops, 0, perm =>
            {
                double l = TourLength(perm);
                if (l < bestLen - 1e-12) { bestLen = l; best = perm.ToArray(); }
            });
            return best.ToList();
        }

        private static void Permute(int[] a, int k, Action<int[]> visit)
        {
            if (k == a.Length) { visit(a); return; }
            for (int i = k; i < a.Length; i++)
            {
                (a[k], a[i]) = (a[i], a[k]);
                Permute(a, k + 1, visit);
                (a[k], a[i]) = (a[i], a[k]);
            }
        }

        public RouteGrade Grade(IReadOnlyList<int> playerOrder, double maxRatio)
        {
            if (maxRatio < 1.0) throw new ArgumentOutOfRangeException(nameof(maxRatio), "ratio below 1.0 is unattainable");
            double player = TourLength(playerOrder);
            double optimal = TourLength(Optimal());
            return new RouteGrade(player, optimal, player <= optimal * maxRatio + 1e-9);
        }
    }
}
