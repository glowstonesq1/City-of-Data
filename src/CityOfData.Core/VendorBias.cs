using System;
using System.Collections.Generic;
using System.Linq;

namespace CityOfData.Core
{
    /// <summary>One shopper. F1 = time-of-day (0 morning..1 night), F2 = budget (0..1). Label 1 = buys sweets.</summary>
    public sealed class Customer
    {
        public double F1 { get; set; }
        public double F2 { get; set; }
        public int Group { get; set; }   // 0 = residents, 1 = visitors
        public int Label { get; set; }
    }

    /// <summary>
    /// Synthetic data where the two groups follow DIFFERENT rules (residents buy sweets by time of day,
    /// visitors by budget). The model never sees the group, as in most real systems, so a skewed sample
    /// teaches it the majority's rule. mulberry32 so the web demo reproduces the exact same data.
    /// </summary>
    public static class CustomerData
    {
        public const double NoiseRate = 0.05;

        public static List<Customer> Generate(int residents, int visitors, uint seed)
        {
            uint state = seed;
            double Next()
            {
                unchecked
                {
                    state += 0x6D2B79F5;
                    uint t = state;
                    t = (t ^ (t >> 15)) * (t | 1);
                    t ^= t + (t ^ (t >> 7)) * (t | 61);
                    return (t ^ (t >> 14)) / 4294967296.0;
                }
            }
            var list = new List<Customer>(residents + visitors);
            for (int g = 0; g < 2; g++)
                for (int i = 0; i < (g == 0 ? residents : visitors); i++)
                {
                    double f1 = Next(), f2 = Next(), noise = Next();
                    int label = (g == 0 ? f1 : f2) > 0.5 ? 1 : 0;
                    if (noise < NoiseRate) label = 1 - label;
                    list.Add(new Customer { F1 = f1, F2 = f2, Group = g, Label = label });
                }
            return list;
        }

        /// <summary>Weights that give every group equal total influence (N / (groups * groupCount)).</summary>
        public static double[] BalancedWeights(IReadOnlyList<Customer> data)
        {
            var counts = data.GroupBy(c => c.Group).ToDictionary(g => g.Key, g => g.Count());
            return data.Select(c => (double)data.Count / (counts.Count * counts[c.Group])).ToArray();
        }
    }

    /// <summary>Logistic regression by full-batch gradient descent. Deterministic: zero init, no shuffling.</summary>
    public sealed class LogisticModel
    {
        public double W1 { get; private set; }
        public double W2 { get; private set; }
        public double Bias { get; private set; }

        public static LogisticModel Train(IReadOnlyList<Customer> data, double[]? weights = null, int epochs = 2000, double lr = 1.0)
        {
            if (data.Count == 0) throw new ArgumentException("no training data");
            if (weights != null && weights.Length != data.Count) throw new ArgumentException("weights length must match data");
            var m = new LogisticModel();
            double total = weights?.Sum() ?? data.Count;
            for (int e = 0; e < epochs; e++)
            {
                double g1 = 0, g2 = 0, gb = 0;
                for (int i = 0; i < data.Count; i++)
                {
                    var c = data[i];
                    double err = (m.Probability(c) - c.Label) * (weights?[i] ?? 1.0);
                    g1 += err * c.F1; g2 += err * c.F2; gb += err;
                }
                m.W1 -= lr * g1 / total; m.W2 -= lr * g2 / total; m.Bias -= lr * gb / total;
            }
            return m;
        }

        public double Probability(Customer c) => 1.0 / (1.0 + Math.Exp(-(W1 * c.F1 + W2 * c.F2 + Bias)));
        public int Predict(Customer c) => Probability(c) >= 0.5 ? 1 : 0;
    }

    public sealed class GroupStats
    {
        public int Group { get; set; }
        public int Count { get; set; }
        public double Accuracy { get; set; }
        public double SweetsPredictedRate { get; set; }
    }

    public sealed class AuditReport
    {
        public double OverallAccuracy { get; set; }
        /// <summary>Only groups with enough test samples to say anything about.</summary>
        public List<GroupStats> Groups { get; } = new();
        /// <summary>Groups too small to judge. Reported, never silently scored.</summary>
        public List<int> TooSmall { get; } = new();
        public double MaxGap { get; set; }
        public int? WorstGroup { get; set; }
        public bool Flagged { get; set; }
    }

    public static class SubgroupAudit
    {
        public static AuditReport Run(LogisticModel model, IReadOnlyList<Customer> test, int minGroupSize = 30, double gapThreshold = 0.10)
        {
            if (test.Count == 0) throw new ArgumentException("no test data");
            var r = new AuditReport { OverallAccuracy = test.Count(c => model.Predict(c) == c.Label) / (double)test.Count };
            foreach (var g in test.GroupBy(c => c.Group).OrderBy(g => g.Key))
            {
                var items = g.ToList();
                if (items.Count < minGroupSize) { r.TooSmall.Add(g.Key); continue; }
                r.Groups.Add(new GroupStats
                {
                    Group = g.Key, Count = items.Count,
                    Accuracy = items.Count(c => model.Predict(c) == c.Label) / (double)items.Count,
                    SweetsPredictedRate = items.Count(c => model.Predict(c) == 1) / (double)items.Count
                });
            }
            if (r.Groups.Count >= 2)
            {
                var worst = r.Groups.OrderBy(s => s.Accuracy).First();
                r.WorstGroup = worst.Group;
                r.MaxGap = r.Groups.Max(s => s.Accuracy) - worst.Accuracy;
                r.Flagged = r.MaxGap > gapThreshold;
            }
            return r;
        }
    }
}
