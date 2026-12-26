/**
 * Portfolio configuration & resume facts for Surya Prakash Nallabothula.
 * Verified URLs extracted directly from the uploaded resume PDF.
 */
export const PROFILE_DATA = {
  fullName: 'Surya Prakash Nallabothula',
  shortName: 'Surya Prakash',
  headline: 'MCA Graduate · Python, MySQL & Applied AI Developer',
  email: 'surya234boya@gmail.com',
  phone: '+91 6305530838',
  location: 'Andhra Pradesh, India',
  summary:
    'MCA graduate with knowledge of Python, MySQL, HTML, CSS and JavaScript. Familiar with database concepts and web development. Improved technical skills through hands-on training and practical projects. Disciplined and patient, with the ability to work effectively in a team. Interested in learning new technologies and building applications that solve real-world problems.',
  links: {
    linkedin: 'https://www.linkedin.com/in/n-surya-prakash-7b3b91376/',
    github: 'https://github.com/nsuryaa05',
    leetcode: 'https://leetcode.com/u/Suryaa_05/',
    certRag: 'https://drive.google.com/file/d/1bhNoKi-vXRFTreQ6L2Yv9rM7CxNujMan/view?usp=sharing',
    certAz900: 'https://drive.google.com/file/d/1IOsu5egeEbzK3a6tDNFQf_bGjLpIswdw/view?usp=sharing'
  },
  skills: [
    {
      category: 'Programming Languages',
      items: [{ name: 'Python', level: 'Intermediate', projects: ['AutoAssist', 'Data Analysis'] }]
    },
    {
      category: 'Database',
      items: [{ name: 'MySQL', level: 'Intermediate', projects: ['AutoAssist', 'ClaimFlow'] }]
    },
    {
      category: 'Web Technologies',
      items: [
        { name: 'HTML5', level: 'Basics + Applied', projects: ['AutoAssist', 'ClaimFlow'] },
        { name: 'CSS3 & Bootstrap', level: 'Basics + Applied', projects: ['AutoAssist', 'ClaimFlow'] },
        { name: 'JavaScript', level: 'Basics + Applied', projects: ['AutoAssist', 'ClaimFlow'] }
      ]
    },
    {
      category: 'Core Competencies',
      items: [
        { name: 'Pandas', level: 'Data Analysis Basics', projects: ['Analytics Lab'] },
        { name: 'NumPy', level: 'Data Analysis Basics', projects: ['Analytics Lab'] },
        { name: 'Matplotlib', level: 'Data Analysis Basics', projects: ['Analytics Lab'] }
      ]
    },
    {
      category: 'AI & Backend Stack (Projects)',
      items: [
        { name: 'Flask', level: 'Project Applied', projects: ['AutoAssist'] },
        { name: 'RAG / FAISS / BM25', level: 'Project Applied', projects: ['AutoAssist'] },
        { name: 'Llama 3.3 70B (OpenRouter)', level: 'Project Applied', projects: ['AutoAssist'] }
      ]
    },
    {
      category: 'Tools',
      items: [
        { name: 'Zoho CRM', level: 'Tooling', projects: ['CRM Workflows'] },
        { name: 'Visual Studio Code', level: 'Daily IDE', projects: ['All Projects'] }
      ]
    }
  ],
  certifications: [
    {
      id: 'certRag',
      title: 'Retrieval Augmented Generation (RAG)',
      issuer: 'IBM (Coursera)',
      date: 'Nov 2026',
      note: 'Applied directly in Toyota Fortuner AutoAssist hybrid search & document grounding.'
    },
    {
      id: 'certAz900',
      title: 'AZ-900 Azure Fundamentals Crash Course',
      issuer: 'Packt (Coursera)',
      date: 'Sep 2026',
      note: 'Cloud concepts, core Azure services, security, compliance, and pricing fundamentals.'
    }
  ],
  education: [
    {
      degree: 'Master of Computer Applications (MCA)',
      institution: 'Vikrama Simhapuri University (VSU), Nellore',
      year: '2026',
      score: '79%'
    },
    {
      degree: 'Bachelor of Science (B.Sc. - MPCs)',
      institution: 'Sai Sree Degree College (Dhone), Kurnool',
      year: '2023',
      score: '70%'
    }
  ]
};
