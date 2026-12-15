using System;
using System.Collections.Generic;
using System.Linq;
using CityOfData.Core;
using Xunit;

namespace CityOfData.Core.Tests
{
    public class RouteSolverTests
    {
        // depot at origin, stops on a 2x2 square around it => optimal closed tour is the perimeter walk.
        private static RouteSolver Square() => new RouteSolver(new[]
        {
            new Point2(0, 0), new Point2(4, 0), new Point2(4, 4), new Point2(0, 4)
        });

        [Fact]
        public void Optimal_tour_of_a_square_is_its_perimeter()
        {
            var s = Square();
            Assert.Equal(16.0, s.TourLength(s.Optimal()), 6);
        }

        [Fact]
        public void Crossing_route_is_graded_worse_than_perimeter()
        {
            var s = Square();
            var crossing = new[] { 2, 1, 3 };   // depot->(4,4)->(4,0)->(0,4)->depot crosses itself
            var g = s.Grade(crossing, 1.15);
            Assert.True(g.Ratio > 1.15);
            Assert.False(g.Passed);
            Assert.True(s.Grade(s.Optimal(), 1.0).Passed);
        }

        [Fact]
        public void Invalid_player_routes_are_rejected()
        {
            var s = Square();
            Assert.Throws<ArgumentException>(() => s.TourLength(new[] { 1, 2 }));        // missing stop
            Assert.Throws<ArgumentException>(() => s.TourLength(new[] { 1, 1, 2 }));     // duplicate
            Assert.Throws<ArgumentException>(() => s.TourLength(new[] { 0, 1, 2 }));     // depot in order
            Assert.Throws<ArgumentException>(() => s.TourLength(new[] { 1, 2, 9 }));     // out of range
        }

        [Fact]
        public void Heuristics_are_never_better_than_optimal_and_two_opt_never_worse_than_its_start()
        {
            var rng = new Random(12345);
            for (int trial = 0; trial < 40; trial++)
            {
                var pts = Enumerable.Range(0, 8).Select(_ => new Point2(rng.NextDouble() * 100, rng.NextDouble() * 100)).ToList();
                var s = new RouteSolver(pts);
                double opt = s.TourLength(s.Optimal());
                var nn = s.NearestNeighbor();
                var improved = s.TwoOpt(nn);
                Assert.True(s.TourLength(nn) >= opt - 1e-9);
                Assert.True(s.TourLength(improved) >= opt - 1e-9);
                Assert.True(s.TourLength(improved) <= s.TourLength(nn) + 1e-9);
            }
        }

        [Fact]
        public void TwoOpt_actually_repairs_a_self_crossing_route()
        {
            var s = Square();
            var crossing = new[] { 2, 1, 3 };
            Assert.True(s.TourLength(crossing) > 16.0 + 1e-6);
            Assert.Equal(16.0, s.TourLength(s.TwoOpt(crossing)), 6);
        }

        [Fact]
        public void Nearest_neighbour_is_deterministic()
        {
            var pts = Enumerable.Range(0, 7).Select(i => new Point2(i * 3 % 11, i * 7 % 13)).ToList();
            Assert.Equal(new RouteSolver(pts).NearestNeighbor(), new RouteSolver(pts).NearestNeighbor());
        }

        [Fact]
        public void Exact_search_refuses_instances_it_cannot_finish()
        {
            var pts = Enumerable.Range(0, RouteSolver.MaxExactNodes + 1).Select(i => new Point2(i, i * i % 7)).ToList();
            Assert.Throws<InvalidOperationException>(() => new RouteSolver(pts).Optimal());
        }

        [Fact]
        public void Mission_param_stop_count_fits_the_exact_solver()
        {
            var json = System.IO.File.ReadAllText(System.IO.Path.Combine(MissionTests.RepoRoot(), "content", "missions", "m001_dabbawala_routes.json"));
            var m = MissionLoader.Parse(json);
            Assert.True(m.Params["stop_count"] + 1 <= RouteSolver.MaxExactNodes, "grading needs the exact optimum; shrink stop_count or add a better solver");
            Assert.True(m.Params["max_ratio_to_optimal"] >= 1.0);
        }
    }
}
