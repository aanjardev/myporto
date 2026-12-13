"use client";
import { useState, useMemo } from "react";
import { Search, X, ChevronDown } from "lucide-react";
import CredentialCard from "@/components/CredentialCard";
import { credentialsData } from "@/data/credentialsData";
import { Credential } from "@/types/credential";

export default function CredentialsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<"all" | Credential["type"]>(
    "all",
  );
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Get all unique skills
  const allSkills = useMemo(() => {
    const skills = new Set<string>();
    credentialsData.forEach((credential) => {
      credential.skills.forEach((skill) => skills.add(skill));
    });
    return Array.from(skills).sort();
  }, []);

  // Filter credentials
  const filteredCredentials = useMemo(() => {
    return credentialsData.filter((credential) => {
      const matchesSearch =
        searchQuery === "" ||
        credential.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        credential.issuer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        credential.skills.some((skill) =>
          skill.toLowerCase().includes(searchQuery.toLowerCase()),
        );

      const matchesType =
        selectedType === "all" || credential.type === selectedType;

      const matchesSkills =
        selectedSkills.length === 0 ||
        selectedSkills.some((skill) => credential.skills.includes(skill));

      return matchesSearch && matchesType && matchesSkills;
    });
  }, [searchQuery, selectedType, selectedSkills]);

  const handleSkillToggle = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setSelectedType("all");
    setSelectedSkills([]);
  };

  const hasActiveFilters =
    searchQuery !== "" || selectedType !== "all" || selectedSkills.length > 0;

  // Type filter pills
  const typePills = [
    { value: "all", label: "All" },
    { value: "certification", label: "Certifications" },
    { value: "award", label: "Awards" },
    { value: "achievement", label: "Achievements" },
    { value: "competition", label: "Competitions" },
    { value: "course", label: "Courses" },
  ];

  return (
    <main
      className="portfolio-list"
      style={{ minHeight: "100vh", background: "var(--canvas-press)" }}
    >
      {/* Hero Banner */}
      {/* <section
        style={{
          background: "var(--canvas-dark)",
          padding: "72px var(--page-gutter) 80px",
          position: "relative",
          overflow: "hidden",
          textAlign: "center",
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.04) 1px, transparent 0)",
            backgroundSize: "32px 32px",
            pointerEvents: "none",
          }}
        />
        <div style={{ maxWidth: 720, margin: "0 auto", position: "relative", zIndex: 10 }}>
          <span
            className="eyebrow-pill"
            style={{
              background: "var(--on-dark-faint)",
              color: "var(--on-dark-muted)",
              border: "1px solid rgba(255,255,255,0.10)",
              marginBottom: 20,
              display: "inline-flex",
            }}
          >
            <Award style={{ width: 12, height: 12 }} />
            My Journey
          </span>
          <h1
            style={{
              fontFamily: "var(--font-display, 'Space Grotesk', sans-serif)",
              fontSize: "clamp(32px, 6vw, 52px)",
              fontWeight: 700,
              color: "var(--on-dark)",
              margin: "0 0 12px",
              letterSpacing: "-0.02em",
            }}
          >
            Credentials & Achievements
          </h1>
          <p className="text-body-lg" style={{ color: "var(--on-dark-muted)", maxWidth: 520, margin: "0 auto" }}>
            Professional certifications, awards, and achievements that validate
            my skills and dedication to continuous learning.
          </p>
        </div>
      </section> */}

      {/* Search & Filter Section */}
      <section
        style={{
          position: "sticky",
          top: 64,
          zIndex: 20,
          background: "rgba(255,255,255,0.97)",
          backdropFilter: "blur(8px)",
          borderBottom: "1px solid var(--hairline-cloud)",
          boxShadow: "0 1px 8px rgba(0,0,0,0.06)",
        }}
      >
        <div
          className="px-5 sm:px-6 py-4"
          style={{ maxWidth: 1328, margin: "0 auto" }}
        >
          <div className="flex flex-col md:flex-row gap-4">
            {/* Search Bar */}
            <div className="flex-1 relative">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                aria-label="Search credentials"
                type="text"
                placeholder="Search by title, issuer, or skill..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 bg-gray-100 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#1E3A5F] focus:bg-white focus:border-transparent outline-none transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Type Filters - Compact Pills */}
            <div className="flex flex-wrap gap-2 items-center">
              {typePills.map((pill) => {
                const isActive = selectedType === pill.value;
                return (
                  <button
                    key={pill.value}
                    aria-pressed={selectedType === pill.value}
                    onClick={() =>
                      setSelectedType(pill.value as "all" | Credential["type"])
                    }
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                      isActive
                        ? "bg-[#1E3A5F] text-white shadow-md"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}

              {/* Skills Filter Toggle Button */}
              <button
                aria-expanded={isFilterOpen}
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`portfolio-filter-toggle inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                  selectedSkills.length > 0
                    ? "bg-[#1E3A5F] text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                <span>Skills</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${isFilterOpen ? "rotate-180" : ""}`}
                />
                {selectedSkills.length > 0 && (
                  <span className="ml-1 bg-white/20 px-1.5 py-0.5 rounded-full text-xs">
                    {selectedSkills.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Skills Filter Dropdown */}
          {isFilterOpen && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex flex-wrap gap-2">
                {allSkills.map((skill) => (
                  <button
                    key={skill}
                    onClick={() => handleSkillToggle(skill)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      selectedSkills.includes(skill)
                        ? "bg-[#1E3A5F] text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {skill}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Results Section */}
      <section style={{ padding: "40px var(--page-gutter) 80px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto" }}>
          {hasActiveFilters && (
            <div className="active-filter-bar" aria-label="Active filters">
              <span className="active-filter-label">Filtered by</span>
              <div className="active-filter-chips">
                {searchQuery && <button className="active-filter-chip" onClick={() => setSearchQuery("")} aria-label="Remove search filter"><span>Search: {searchQuery}</span><X size={12} aria-hidden="true" /></button>}
                {selectedType !== "all" && <button className="active-filter-chip" onClick={() => setSelectedType("all")} aria-label="Remove credential type filter"><span>{selectedType.charAt(0).toUpperCase() + selectedType.slice(1)}</span><X size={12} aria-hidden="true" /></button>}
                {selectedSkills.map(skill => <button key={skill} className="active-filter-chip" onClick={() => handleSkillToggle(skill)} aria-label={`Remove ${skill} filter`}><span>{skill}</span><X size={12} aria-hidden="true" /></button>)}
              </div>
              <button className="active-filter-clear" onClick={clearAllFilters} aria-label="Clear all filters">Clear all</button>
            </div>
          )}

          {/* Credentials Grid */}
          {filteredCredentials.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
              {filteredCredentials.map((credential) => (
                <CredentialCard key={credential.id} credential={credential} />
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-white rounded-2xl border border-gray-200">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Search className="w-8 h-8 text-gray-400" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                No credentials found
              </h3>
              <p className="text-gray-500 mb-4">
                Try adjusting your search or filter criteria
              </p>
              <button
                onClick={clearAllFilters}
                className="text-[#1E3A5F] hover:text-[#152C48] font-semibold underline"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
