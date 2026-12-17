"""Match explicit skill names and common aliases. No inferred proficiency."""

import re
import unicodedata

# Each line is a category. Separate aliases for one skill with a vertical bar.
CATALOG = {
    "Languages": [
        "Python|Python 3|Python3",
        "Java",
        "JavaScript|JS",
        "TypeScript|TS",
        "C++|CPP",
        "C#|C Sharp",
        "SQL",
        "Rust",
        "Go|Golang",
        "Ruby",
        "Swift",
        "PHP",
        "Kotlin",
        "Scala",
        "MATLAB",
        "Bash",
        "Shell scripting",
        "Dart",
        "Perl",
        "Objective-C",
        "Assembly",
        "Lua",
        "Haskell",
        "Julia",
    ],
    "Web & mobile": [
        "HTML|HTML5",
        "CSS|CSS3",
        "React|React.js|ReactJS",
        "React Native",
        "Node.js|NodeJS|Node JS",
        "Next.js|NextJS",
        "Express.js|ExpressJS|Express",
        "Vue.js|Vue|VueJS",
        "Angular",
        "Tailwind CSS|Tailwind",
        "Redux",
        "FastAPI",
        "Flask",
        "Django",
        "Spring Boot",
        ".NET|dotnet",
        "ASP.NET",
        "REST APIs|REST API|RESTful APIs|RESTful API|RESTful|REST",
        "GraphQL",
        "Flutter",
        "Android",
        "iOS",
        "Svelte",
        "Bootstrap",
    ],
    "Data & machine learning": [
        "PostgreSQL|Postgres",
        "MySQL",
        "SQLite",
        "MongoDB",
        "Redis",
        "SQLAlchemy",
        "Firebase",
        "DynamoDB",
        "Snowflake",
        "BigQuery",
        "SQL Server",
        "Oracle Database",
        "Pandas",
        "NumPy",
        "SciPy",
        "Matplotlib",
        "scikit-learn|sklearn|scikit learn",
        "PyTorch",
        "TensorFlow",
        "Keras",
        "OpenCV",
        "spaCy",
        "Hugging Face|HuggingFace",
        "Sentence Transformers|sentence-transformers",
        "NLP|natural language processing",
        "Machine learning|ML",
        "Deep learning",
        "Computer vision",
        "LLMs|LLM|large language models",
        "OpenAI API",
        "Apache Spark|Spark|PySpark",
        "Kafka",
        "Airflow",
        "Tableau",
        "Power BI",
        "Excel",
    ],
    "Cloud & tools": [
        "Git",
        "GitHub",
        "GitHub Actions",
        "GitLab",
        "Docker",
        "Kubernetes|K8s",
        "AWS|Amazon Web Services",
        "Azure|Microsoft Azure",
        "Google Cloud|GCP",
        "Terraform",
        "Jenkins",
        "CI/CD|CI CD",
        "Linux",
        "Unix",
        "Jupyter",
        "Postman",
        "pytest",
        "JUnit",
        "Jest",
        "Selenium",
        "Playwright",
        "Figma",
        "Jira",
        "Vite",
        "npm",
        "VS Code|Visual Studio Code",
        "PowerShell",
        "Ansible",
        "Nginx",
        "Vercel",
        "Heroku",
        "Hadoop",
    ],
}


def detect_skills(text: str) -> dict[str, list[str]]:
    # Normalize ligatures, hyphens and line wraps before matching multi-word terms.
    text = unicodedata.normalize("NFKC", text).replace("‐", "-").replace("‑", "-")
    text = " ".join(text.split())
    groups = {}
    for category, entries in CATALOG.items():
        matches = set()
        for entry in entries:
            name, *aliases = entry.split("|")
            for term in [name, *aliases]:
                # Match whole names, including punctuation in C++ and C#.
                flags = 0 if term in {"Go", "JS", "TS", "REST", "ML"} else re.IGNORECASE
                left = r"(?<![\w.])" if term in {"JS", "TS"} else r"(?<!\w)"
                if re.search(left + re.escape(term) + r"(?![\w+#])", text, flags):
                    matches.add(name)
                    break
        if category == "Languages":
            if re.search(r"(?<![\w-])C(?![\w+#]| Sharp)", text):
                matches.add("C")
            if re.search(r"(?<!\w)R(?![\w&])", text):
                matches.add("R")
        if matches:
            groups[category] = sorted(matches, key=str.casefold)
    return groups
