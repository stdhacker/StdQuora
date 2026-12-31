/**
 * Single centralized application configuration.
 * Change `name`, `shortName`, `slug`, or `appId` here to rebrand across Web, Desktop, and Mobile.
 */
export const APP_CONFIG = {
  name: "STD QUORA",
  shortName: "STD QUORA",
  slug: "std-quora",
  appId: "com.stdquora.app",
  version: "3.0.0",
  tagline: "BYOK-first multi-provider AI workspace",
  webBasePath: "/StdQuora/",
  releaseChannel: "v3.0.0",
  githubRepo: "stdhacker/StdQuora",
  sharedGatewayEnabledByDefault: false,
  developer: {
    name: "Nitesh",
    role: "Aspiring Cybersecurity Enthusiast",
    bio: "I am a Computer Science student and an aspiring cybersecurity enthusiast passionate about cybersecurity, technology, and digital security. I enjoy exploring security tools, learning new technologies, and building practical projects to enhance my technical knowledge.",
    interests: [
      "Cybersecurity",
      "SOC & Threat Analysis",
      "Digital Forensics",
      "Incident Response",
      "Ethical Hacking",
      "Network Security",
    ],
    github: "https://github.com/stdhacker",
    githubHandle: "stdhacker",
    linkedin: "https://linkedin.com/in/stdnitesh",
    linkedinHandle: "stdnitesh",
    telegram: "https://t.me/stdhackerbot",
    telegramHandle: "@stdhackerbot",
    instagram: "https://instagram.com/n1tesh_0x",
    instagramHandle: "@n1tesh_0x",
  },
} as const;

export type AppConfig = typeof APP_CONFIG;
