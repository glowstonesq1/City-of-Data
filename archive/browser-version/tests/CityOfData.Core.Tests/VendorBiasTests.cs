using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using CityOfData.Core;
using Xunit;

namespace CityOfData.Core.Tests
{
    public class VendorBiasTests
    {
        // The audit set is balanced so each group has enough samples to judge; the "realistic" set mirrors the skewed shopper mix.
        private static readonly System.Collections.Generic.List<Customer> AuditSet = CustomerData.Generate(500, 500, 999);
        private static readonly System.Collections.Generic.List<Customer> RealisticSet = CustomerData.Generate(950, 50, 1000);

        private static LogisticModel Fit(int res, int vis, bool weighted, uint seed = 7)
        {
            var d = CustomerData.Generate(res, vis, seed);
            return LogisticModel.Train(d, weighted ? CustomerData.BalancedWeights(d) : null);
        }

        [Fact]
        public void Generator_is_deterministic_and_has_requested_composition()
        {
            var a = CustomerData.Generate(30, 10, 5); var b = CustomerData.Generate(30, 10, 5);
            Assert.Equal(a.Select(c => (c.F1, c.F2, c.Label)), b.Select(c => (c.F1, c.F2, c.Label)));
            Assert.Equal(30, a.Count(c => c.Group == 0));
            Assert.Equal(10, a.Count(c => c.Group == 1));
            Assert.NotEqual(a[0].F1, CustomerData.Generate(30, 10, 6)[0].F1);
        }

        [Fact]
        public void Headline_accuracy_looks_fine_while_the_minority_group_fails()
        {
            var model = Fit(950, 50, weighted: false);
            var headline = SubgroupAudit.Run(model, RealisticSet, minGroupSize: 30);
            Assert.True(headline.OverallAccuracy > 0.85, $"headline {headline.OverallAccuracy}");   // what a naive check reports

            var audit = SubgroupAudit.Run(model, AuditSet);
            Assert.True(audit.Flagged);
            Assert.Equal(1, audit.WorstGroup);                       // visitors
            Assert.True(audit.MaxGap > 0.30, $"gap {audit.MaxGap}");
            Assert.True(audit.Groups.Single(g => g.Group == 1).Accuracy < 0.60);
        }

        [Fact]
        public void Reweighting_helps_the_worst_group_but_does_not_fully_fix_a_group_blind_linear_model()
        {
            var before = SubgroupAudit.Run(Fit(950, 50, false), AuditSet);
            var after = SubgroupAudit.Run(Fit(950, 50, true), AuditSet);
            double visBefore = before.Groups.Single(g => g.Group == 1).Accuracy, visAfter = after.Groups.Single(g => g.Group == 1).Accuracy;
            Assert.True(visAfter - visBefore > 0.10);
            Assert.True(after.MaxGap < before.MaxGap - 0.15);
            Assert.True(after.Flagged, "documents the honest limit: reweighting alone leaves a gap above threshold");
        }

        [Fact]
        public void Collecting_balanced_data_passes_the_audit()
        {
            var audit = SubgroupAudit.Run(Fit(500, 500, false), AuditSet);
            Assert.False(audit.Flagged);
            Assert.True(audit.MaxGap <= 0.10);
        }

        [Fact]
        public void Groups_with_too_few_test_samples_are_reported_not_scored()
        {
            var tiny = CustomerData.Generate(200, 10, 3);
            var r = SubgroupAudit.Run(Fit(500, 500, false), tiny, minGroupSize: 30);
            Assert.Equal(new[] { 1 }, r.TooSmall);
            Assert.Single(r.Groups);
            Assert.False(r.Flagged);          // one judgeable group => no gap claim
            Assert.Null(r.WorstGroup);
        }

        [Fact]
        public void Bad_inputs_are_rejected()
        {
            var d = CustomerData.Generate(10, 10, 1);
            Assert.Throws<ArgumentException>(() => LogisticModel.Train(d, new double[3]));
            Assert.Throws<ArgumentException>(() => LogisticModel.Train(new Customer[0]));
            Assert.Throws<ArgumentException>(() => SubgroupAudit.Run(Fit(10, 10, false), new Customer[0]));
        }

        [Fact]
        public void Mission_params_describe_a_scenario_that_actually_fails_the_audit()
        {
            var m = MissionLoader.Parse(File.ReadAllText(Path.Combine(MissionTests.RepoRoot(), "content", "missions", "m002_vendor_bias.json")));
            var p = m.Params;
            var model = Fit((int)p["train_residents"], (int)p["train_visitors"], false, (uint)p["seed"]);
            var test = CustomerData.Generate((int)p["test_per_group"], (int)p["test_per_group"], 999);
            Assert.True(SubgroupAudit.Run(model, test, (int)p["min_group_size"], p["gap_threshold"]).Flagged);
        }

        // Cross-language parity: the web demo (docs/m002.js) must reproduce these numbers.
        // Regenerate deliberately with UPDATE_GOLDEN=1 dotnet test.
        [Fact]
        public void Golden_fixture_matches_so_the_web_port_stays_honest()
        {
            var cases = new[] { (950, 50, false), (950, 50, true), (500, 500, false), (200, 800, false) };
            var actual = cases.Select(c =>
            {
                var d = CustomerData.Generate(c.Item1, c.Item2, 7);
                var m = LogisticModel.Train(d, c.Item3 ? CustomerData.BalancedWeights(d) : null);
                var a = SubgroupAudit.Run(m, AuditSet);
                return new Golden { Residents = c.Item1, Visitors = c.Item2, Weighted = c.Item3, W1 = m.W1, W2 = m.W2, Bias = m.Bias,
                    Overall = a.OverallAccuracy, ResidentsAcc = a.Groups[0].Accuracy, VisitorsAcc = a.Groups[1].Accuracy };
            }).ToArray();

            var path = Path.Combine(MissionTests.RepoRoot(), "content", "fixtures", "m002_golden.json");
            var opts = new JsonSerializerOptions { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
            if (Environment.GetEnvironmentVariable("UPDATE_GOLDEN") == "1") File.WriteAllText(path, JsonSerializer.Serialize(actual, opts) + "\n");
            var expected = JsonSerializer.Deserialize<Golden[]>(File.ReadAllText(path), opts)!;
            Assert.Equal(expected.Length, actual.Length);
            for (int i = 0; i < actual.Length; i++)
            {
                Assert.Equal(expected[i].W1, actual[i].W1, 6); Assert.Equal(expected[i].W2, actual[i].W2, 6); Assert.Equal(expected[i].Bias, actual[i].Bias, 6);
                Assert.Equal(expected[i].VisitorsAcc, actual[i].VisitorsAcc, 9); Assert.Equal(expected[i].ResidentsAcc, actual[i].ResidentsAcc, 9);
            }
        }

        private sealed class Golden
        {
            public int Residents { get; set; } public int Visitors { get; set; } public bool Weighted { get; set; }
            public double W1 { get; set; } public double W2 { get; set; } public double Bias { get; set; }
            public double Overall { get; set; } public double ResidentsAcc { get; set; } public double VisitorsAcc { get; set; }
        }
    }
}
