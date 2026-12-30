// Fixed Android PIE launcher for libnode.so (UYouMu TV + Android).
// Root fix: NEVER treat node::Start() returning 0 as "library not found".
// Calling node::Start twice in one process triggers CHECK(!init_call) abort (SIGABRT 134).
#include <dlfcn.h>
#include <dirent.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

typedef int (*node_start_fn)(int, char **);
#define TRY_NEXT ((int)0x7ffffffe)

static void dir_of_path(const char *file, char *out, size_t size) {
    out[0] = '\0';
    if (file == NULL || file[0] != '/') return;
    if (strlen(file) + 1 > size) return;
    strcpy(out, file);
    char *slash = strrchr(out, '/');
    if (slash == NULL || slash == out) { out[0] = '\0'; return; }
    *slash = '\0';
}

static void preload_companions(const char *libpath) {
    char dir[4200];
    dir_of_path(libpath, dir, sizeof(dir));
    if (dir[0] == '\0') return;
    DIR *d = opendir(dir);
    if (d == NULL) return;
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        const char *name = e->d_name;
        int is_companion = (strncmp(name, "libc++_shared", 13) == 0 || strncmp(name, "libc++_", 7) == 0)
            && strstr(name, ".so") != NULL && strcmp(name, "libnode.so") != 0;
        if (!is_companion) continue;
        char full[4300];
        if (strlen(dir) + strlen(name) + 2 > sizeof(full)) continue;
        snprintf(full, sizeof(full), "%s/%s", dir, name);
        dlopen(full, RTLD_NOW | RTLD_GLOBAL);
    }
    closedir(d);
}

static int try_start(const char *path, int argc, char **argv) {
    preload_companions(path);
    void *handle = dlopen(path, RTLD_NOW | RTLD_GLOBAL);
    if (handle == NULL) {
        fprintf(stderr, "logvar-node: dlopen %s failed: %s\n", path, dlerror());
        return TRY_NEXT;
    }
    node_start_fn start = (node_start_fn)dlsym(handle, "_ZN4node5StartEiPPc");
    if (start == NULL) {
        fprintf(stderr, "logvar-node: node::Start missing in %s\n", path);
        dlclose(handle);
        return TRY_NEXT;
    }
    // Once node::Start is invoked, its return code IS the process exit code.
    // Never call node::Start a second time in this process.
    return start(argc, argv);
}

static int dir_of(const char *from, char *out, size_t size, const char *name) {
    if (from == NULL || from[0] != '/') return 0;
    if (strlen(from) + 1 > size) return 0;
    strcpy(out, from);
    char *slash = strrchr(out, '/');
    if (slash == NULL) return 0;
    *slash = '\0';
    if (strlen(out) + strlen(name) + 2 > size) return 0;
    strcat(out, "/");
    strcat(out, name);
    return 1;
}

int main(int argc, char **argv) {
    char path[4300];
    int r = TRY_NEXT;

    const char *override_path = getenv("LOGVAR_NODE_LIB");
    if (override_path != NULL && override_path[0] == '/') {
        r = try_start(override_path, argc, argv);
        if (r != TRY_NEXT) return r;
    }

    char exe[4096];
    ssize_t n = readlink("/proc/self/exe", exe, sizeof(exe) - 1);
    if (n > 0) {
        exe[n] = '\0';
        if (dir_of(exe, path, sizeof(path), "libnode.so")) {
            r = try_start(path, argc, argv);
            if (r != TRY_NEXT) return r;
        }
    }

    if (argc > 0 && dir_of(argv[0], path, sizeof(path), "libnode.so")) {
        r = try_start(path, argc, argv);
        if (r != TRY_NEXT) return r;
    }

    r = try_start("libnode.so", argc, argv);
    if (r != TRY_NEXT) return r;

    fprintf(stderr, "logvar-node: unable to locate a usable libnode.so\n");
    return 127;
}
