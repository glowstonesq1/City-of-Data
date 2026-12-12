using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace CityOfData.Core
{
    public enum ObjectiveType { Collect, Routing, Puzzle, Dialogue, Minigame }

    /// <summary>Controlled vocabulary so curriculum coverage can be audited. Extend deliberately.</summary>
    public static class ConceptVocabulary
    {
        public static readonly HashSet<string> Allowed = new HashSet<string>
        {
            "optimization", "graph_search", "classification", "dataset_bias", "forecasting",
            "reinforcement_learning", "computer_vision", "nlp", "retrieval", "evaluation",
            "uncertainty", "ethics"
        };
    }

    public sealed class ObjectiveDefinition
    {
        [JsonPropertyName("id")] public string Id { get; set; } = "";
        [JsonPropertyName("type")] public ObjectiveType Type { get; set; }
        [JsonPropertyName("target")] public int Target { get; set; } = 1;
        [JsonPropertyName("text_key")] public string TextKey { get; set; } = "";
    }

    public sealed class MissionDefinition
    {
        [JsonPropertyName("id")] public string Id { get; set; } = "";
        [JsonPropertyName("title_key")] public string TitleKey { get; set; } = "";
        [JsonPropertyName("district")] public string District { get; set; } = "";
        /// <summary>1 = introductory (ages ~11+), 2 = intermediate, 3 = advanced/optional.</summary>
        [JsonPropertyName("tier")] public int Tier { get; set; } = 1;
        [JsonPropertyName("concept_tags")] public List<string> ConceptTags { get; set; } = new();
        [JsonPropertyName("npc_intro")] public string NpcIntro { get; set; } = "";
        [JsonPropertyName("objectives")] public List<ObjectiveDefinition> Objectives { get; set; } = new();
        /// <summary>The learning check: a sentence of what the player must be able to explain afterwards.</summary>
        [JsonPropertyName("learning_check")] public string LearningCheck { get; set; } = "";
        [JsonPropertyName("debrief_key")] public string DebriefKey { get; set; } = "";
        /// <summary>Mission-type specific tunables, e.g. {"max_ratio_to_optimal": 1.15}.</summary>
        [JsonPropertyName("params")] public Dictionary<string, double> Params { get; set; } = new();
    }

    public sealed class ValidationResult
    {
        public List<string> Errors { get; } = new();
        public bool IsValid => Errors.Count == 0;
    }

    public static class MissionValidator
    {
        public static ValidationResult Validate(MissionDefinition m)
        {
            var r = new ValidationResult();
            if (string.IsNullOrWhiteSpace(m.Id)) r.Errors.Add("id is required");
            if (string.IsNullOrWhiteSpace(m.TitleKey)) r.Errors.Add($"{m.Id}: title_key is required");
            if (string.IsNullOrWhiteSpace(m.District)) r.Errors.Add($"{m.Id}: district is required");
            if (m.Tier < 1 || m.Tier > 3) r.Errors.Add($"{m.Id}: tier must be 1..3");
            if (m.ConceptTags.Count == 0) r.Errors.Add($"{m.Id}: at least one concept tag is required");
            foreach (var t in m.ConceptTags.Where(t => !ConceptVocabulary.Allowed.Contains(t)))
                r.Errors.Add($"{m.Id}: unknown concept tag '{t}'");
            if (string.IsNullOrWhiteSpace(m.LearningCheck))
                r.Errors.Add($"{m.Id}: learning_check is required (no mission without a stated learning outcome)");
            if (string.IsNullOrWhiteSpace(m.DebriefKey)) r.Errors.Add($"{m.Id}: debrief_key is required");
            if (m.Objectives.Count == 0) r.Errors.Add($"{m.Id}: at least one objective is required");
            foreach (var dup in m.Objectives.GroupBy(o => o.Id).Where(g => g.Count() > 1))
                r.Errors.Add($"{m.Id}: duplicate objective id '{dup.Key}'");
            foreach (var o in m.Objectives)
            {
                if (string.IsNullOrWhiteSpace(o.Id)) r.Errors.Add($"{m.Id}: objective with empty id");
                if (o.Target < 1) r.Errors.Add($"{m.Id}/{o.Id}: target must be >= 1");
            }
            return r;
        }
    }

    public static class MissionLoader
    {
        private static readonly JsonSerializerOptions Options = new()
        {
            PropertyNameCaseInsensitive = false,
            ReadCommentHandling = JsonCommentHandling.Skip,
            Converters = { new JsonStringEnumConverter() }
        };

        /// <summary>Parses and validates. Throws <see cref="InvalidMissionException"/> with all problems listed.</summary>
        public static MissionDefinition Parse(string json)
        {
            MissionDefinition? m;
            try { m = JsonSerializer.Deserialize<MissionDefinition>(json, Options); }
            catch (JsonException e) { throw new InvalidMissionException(new[] { "malformed JSON: " + e.Message }); }
            if (m == null) throw new InvalidMissionException(new[] { "empty mission document" });
            var v = MissionValidator.Validate(m);
            if (!v.IsValid) throw new InvalidMissionException(v.Errors);
            return m;
        }
    }

    public sealed class InvalidMissionException : Exception
    {
        public IReadOnlyList<string> Problems { get; }
        public InvalidMissionException(IEnumerable<string> problems)
            : base("Invalid mission: " + string.Join("; ", problems)) { Problems = problems.ToList(); }
    }

    /// <summary>Runtime progress of one mission. Pure logic; no engine types, so it is testable without Unity.</summary>
    public sealed class MissionRun
    {
        private readonly Dictionary<string, int> _progress;
        public MissionDefinition Definition { get; }
        public event Action<string>? ObjectiveCompleted;
        public event Action? MissionCompleted;

        public MissionRun(MissionDefinition def)
        {
            Definition = def;
            _progress = def.Objectives.ToDictionary(o => o.Id, _ => 0);
        }

        public int Progress(string objectiveId) => _progress[objectiveId];

        public bool IsObjectiveComplete(string objectiveId) =>
            _progress[objectiveId] >= Definition.Objectives.First(o => o.Id == objectiveId).Target;

        public bool IsComplete => Definition.Objectives.All(o => IsObjectiveComplete(o.Id));

        /// <summary>Adds progress. Unknown objective ids throw: silent no-ops hide content bugs.</summary>
        public void Report(string objectiveId, int amount = 1)
        {
            if (!_progress.ContainsKey(objectiveId))
                throw new ArgumentException($"Mission {Definition.Id} has no objective '{objectiveId}'");
            if (amount < 0) throw new ArgumentOutOfRangeException(nameof(amount));
            bool wasDone = IsObjectiveComplete(objectiveId);
            bool wasMissionDone = IsComplete;
            var target = Definition.Objectives.First(o => o.Id == objectiveId).Target;
            _progress[objectiveId] = Math.Min(target, _progress[objectiveId] + amount);
            if (!wasDone && IsObjectiveComplete(objectiveId)) ObjectiveCompleted?.Invoke(objectiveId);
            if (!wasMissionDone && IsComplete) MissionCompleted?.Invoke();
        }
    }
}
