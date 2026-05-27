import { create } from "zustand";
import { Project, FileMetadata, IndexingJob } from "../types";

interface ProjectState {
  projects: Project[];
  currentProject: Project | null;
  files: FileMetadata[];
  indexingJob: IndexingJob | null;
  setProjects: (projects: Project[]) => void;
  setCurrentProject: (project: Project | null) => void;
  setFiles: (files: FileMetadata[]) => void;
  setIndexingJob: (job: IndexingJob | null) => void;
  addProject: (project: Project) => void;
  removeProject: (projectId: number) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  projects: [],
  currentProject: null,
  files: [],
  indexingJob: null,

  setProjects: (projects) => set({ projects }),
  setCurrentProject: (currentProject) => set({ currentProject }),
  setFiles: (files) => set({ files }),
  setIndexingJob: (indexingJob) => set({ indexingJob }),
  
  addProject: (project) => set((state) => {
    const exists = state.projects.some((p) => p.id === project.id);
    if (exists) {
      return { projects: state.projects.map((p) => p.id === project.id ? project : p) };
    }
    return { projects: [...state.projects, project] };
  }),

  removeProject: (projectId) => set((state) => ({
    projects: state.projects.filter((p) => p.id !== projectId),
    currentProject: state.currentProject?.id === projectId ? null : state.currentProject
  })),
}));
