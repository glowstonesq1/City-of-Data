using System;
using System.IO;
using System.Linq;
using CityOfData.Core;
using Xunit;

namespace CityOfData.Core.Tests
{
    public class MissionTests
    {
        internal static string RepoRoot()
        {
            var dir = new DirectoryInfo(AppContext.BaseDirectory);
            while (dir != null && !File.Exists(Path.Combine(dir.FullName, "CityOfData.sln"))) dir = dir.Parent;
            return dir?.FullName ?? throw new InvalidOperationException("repo root not found");
        }

        public static TheoryData<string> MissionFiles()
        {
            var d = new TheoryData<string>();
            foreach (var f in Directory.GetFiles(Path.Combine(RepoRoot(), "content", "missions"), "*.json")) d.Add(f);
            return d;
        }

        [Theory, MemberData(nameof(MissionFiles))]
        public void Every_shipped_mission_file_parses_and_validates(string path)
        {
            var m = MissionLoader.Parse(File.ReadAllText(path));
            Assert.Equal(Path.GetFileNameWithoutExtension(path), m.Id); // filename == id keeps content greppable
        }

        [Fact]
        public void Mission_ids_are_unique_across_content()
        {
            var ids = Directory.GetFiles(Path.Combine(RepoRoot(), "content", "missions"), "*.json")
                .Select(f => MissionLoader.Parse(File.ReadAllText(f)).Id).ToList();
            Assert.Equal(ids.Count, ids.Distinct().Count());
        }

        [Fact]
        public void Loader_reports_all_problems_at_once()
        {
            var ex = Assert.Throws<InvalidMissionException>(() => MissionLoader.Parse(
                "{\"id\":\"x\",\"concept_tags\":[\"magic\"],\"objectives\":[]}"));
            Assert.Contains(ex.Problems, p => p.Contains("unknown concept tag 'magic'"));
            Assert.Contains(ex.Problems, p => p.Contains("learning_check"));
            Assert.Contains(ex.Problems, p => p.Contains("at least one objective"));
        }

        [Fact]
        public void Malformed_json_is_a_clean_error_not_a_crash()
        {
            Assert.Throws<InvalidMissionException>(() => MissionLoader.Parse("{ not json"));
        }

        [Fact]
        public void Duplicate_objective_ids_are_rejected()
        {
            var json = File.ReadAllText(Path.Combine(RepoRoot(), "content", "missions", "m001_dabbawala_routes.json"))
                .Replace("\"submit_route\"", "\"mark_stops\"");
            var ex = Assert.Throws<InvalidMissionException>(() => MissionLoader.Parse(json));
            Assert.Contains(ex.Problems, p => p.Contains("duplicate objective id"));
        }

        [Fact]
        public void MissionRun_completes_only_when_every_objective_is_done_and_fires_events_once()
        {
            var def = MissionLoader.Parse(File.ReadAllText(Path.Combine(RepoRoot(), "content", "missions", "m001_dabbawala_routes.json")));
            var run = new MissionRun(def);
            int objDone = 0, missionDone = 0;
            run.ObjectiveCompleted += _ => objDone++;
            run.MissionCompleted += () => missionDone++;

            run.Report("mark_stops", 5);
            Assert.False(run.IsObjectiveComplete("mark_stops"));
            run.Report("mark_stops", 100);           // over-reporting clamps, does not re-fire
            run.Report("mark_stops", 1);
            run.Report("submit_route");
            Assert.False(run.IsComplete);
            run.Report("compare");

            Assert.True(run.IsComplete);
            Assert.Equal(3, objDone);
            Assert.Equal(1, missionDone);
        }

        [Fact]
        public void Unknown_objective_throws_instead_of_silently_ignoring()
        {
            var def = MissionLoader.Parse(File.ReadAllText(Path.Combine(RepoRoot(), "content", "missions", "m001_dabbawala_routes.json")));
            Assert.Throws<ArgumentException>(() => new MissionRun(def).Report("typo"));
        }
    }
}
