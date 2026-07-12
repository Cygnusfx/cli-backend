interface GitHubUser {
  login: string;
  id: number;
}

// Given a GitHub access token (the CLI got this from device flow),
// ask GitHub "who does this token belong to?"
export async function getGitHubUser(githubToken: string): Promise<GitHubUser> {
  const res = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
    },
  });

  if (!res.ok) {
    throw new Error("Invalid GitHub token");
  }

  const data = await res.json();
  // console.log("GitHub API response:", data);
  return {
    login: data.login,
    id: data.id,
  };
}
