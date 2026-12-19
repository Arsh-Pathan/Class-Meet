/**
 * Lightweight, safe Python formatter for beginner classroom programs.
 * - Converts leading tabs to 4 spaces
 * - Trims trailing whitespace
 * - Ensures clean spacing after commas outside strings/comments
 * - Collapses 3+ consecutive blank lines into at most 2
 * - Preserves indentation and string literals strictly
 */
export function formatPythonCode(source: string): string {
  const lines = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  let blankStreak = 0;

  for (const rawLine of lines) {
    // Replace leading tabs with 4 spaces
    const leadingMatch = rawLine.match(/^([ \t]*)/);
    const leadingRaw = leadingMatch ? leadingMatch[1] : '';
    const leading = leadingRaw.replace(/\t/g, '    ');
    const body = rawLine.slice(leadingRaw.length).replace(/\s+$/, '');

    if (body.length === 0) {
      blankStreak += 1;
      if (blankStreak <= 2) {
        out.push('');
      }
      continue;
    }
    blankStreak = 0;

    // Normalize comma spacing & trailing spaces outside strings/comments
    let formattedBody = '';
    let inString: string | null = null;
    let escaped = false;

    for (let i = 0; i < body.length; i++) {
      const ch = body[i];

      if (inString) {
        formattedBody += ch;
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === inString) {
          inString = null;
        }
        continue;
      }

      if (ch === '#') {
        // Keep rest of comment as-is, trimmed right
        formattedBody += body.slice(i).replace(/\s+$/, '');
        break;
      }

      if (ch === '"' || ch === "'") {
        // Handle triple quotes cleanly by keeping them intact
        const triple = body.slice(i, i + 3);
        if (triple === '"""' || triple === "'''") {
          formattedBody += body.slice(i);
          break;
        }
        inString = ch;
        formattedBody += ch;
        continue;
      }

      if (ch === ',') {
        formattedBody = formattedBody.replace(/[ \t]+$/, '');
        formattedBody += ',';
        const next = body[i + 1];
        if (next && next !== ' ' && next !== '\t' && next !== ')' && next !== ']' && next !== '}') {
          formattedBody += ' ';
        }
        continue;
      }

      formattedBody += ch;
    }

    out.push(leading + formattedBody.replace(/\s+$/, ''));
  }

  // Trim trailing empty lines and end with a single newline
  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }

  return out.length > 0 ? out.join('\n') + '\n' : '';
}

export const PYTHON_EXAMPLES: Array<{ id: string; label: string; code: string }> = [
  {
    id: 'hello-input',
    label: 'Hello + User Input',
    code: `# Welcome to ClassMate Python Lab!
print("Hello, ClassMate!")

name = input("Enter your name: ")
print("Welcome", name)
`,
  },
  {
    id: 'loops',
    label: 'For Loop (Table)',
    code: `# Multiplication table using a for loop
num = int(input("Enter a number: "))

for i in range(1, 11):
    print(f"{num} x {i} = {num * i}")
`,
  },
  {
    id: 'conditions',
    label: 'If / Else (Even or Odd)',
    code: `# Check if a number is even or odd
n = int(input("Enter an integer: "))

if n % 2 == 0:
    print(n, "is Even")
else:
    print(n, "is Odd")
`,
  },
  {
    id: 'functions',
    label: 'Functions & Math',
    code: `def calculate_average(marks):
    total = sum(marks)
    return total / len(marks)

scores = [85, 92, 78, 90, 88]
avg = calculate_average(scores)
print("Scores:", scores)
print("Average:", round(avg, 2))
`,
  },
  {
    id: 'lists',
    label: 'Lists & Iteration',
    code: `# Working with Python lists
languages = ["Python", "C", "Java", "JavaScript"]
languages.append("SQL")

print("Total languages:", len(languages))
for idx, lang in enumerate(languages, start=1):
    print(f"{idx}. {lang}")
`,
  },
];
