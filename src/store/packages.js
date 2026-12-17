import axios from 'axios';
import { coerce, satisfies, intersects, eq, valid, validRange, parse } from 'semver';

import details from 'contao-package-list/src/store/packages/details';
import features from 'contao-package-list/src/store/packages/features';
import uploads from './packages/uploads';

const hiddenPackages = ['contao/core-bundle', 'contao/installation-bundle', 'contao/conflicts'];
const isCountable = (name) => name.includes('/') && !hiddenPackages.includes(name);
const isVisible = (name, getters) => isCountable(name) && !getters.packageFeature(name);

// Composer's ~5.7 allows later 5.x releases.
const composerRange = (constraint, options) =>
    validRange(
        constraint.replace(/(^|[\s|])~\s*v?(\d+)\.(\d+)(?=$|[\s|])/gi, (_, prefix, major, minor) => `${prefix}>=${major}.${minor} <${Number(major) + 1}`),
        options,
    ) ?? '';

export default {
    namespaced: true,

    modules: {
        details,
        uploads,
    },

    state: {
        root: null,
        local: null,
        installed: null,
        required: {},
        add: {},
        change: {},
        update: [],
        remove: [],
    },

    getters: {
        hasRoot: (state) => !!state.root,
        packageInstalled: (state, g) => (name) => Object.keys(state.installed).includes(name) && !g.packageMissing(name),
        versionInstalled: (state) => (name, version) => Object.keys(state.installed).includes(name) && state.installed[name].version === version,
        packageRoot: (state) => (name) => !!state.root && Object.keys(state.root.require).includes(name),
        packageRequired: (state) => (name) => Object.keys(state.required).includes(name) && !!state.required[name].constraint,
        packageMissing: (state) => (name) => Object.keys(state.required).includes(name) && !state.required[name].constraint,
        packageAdded: (state) => (name) => Object.keys(state.add).includes(name),
        packageChanged: (state) => (name) => Object.keys(state.change).includes(name),
        packageUpdated: (state) => (name) => state.update.includes(name),
        packageRemoved: (state) => (name) => state.remove.includes(name),
        packageFeatures: () => (name) => (features[name] ? features[name] : {}),
        packageFeature: (s, g) => (name) => !!Object.keys(features).find((pkg) => features[pkg][name] && (g.packageInstalled(pkg) || g.packageRequired(pkg))),
        packageVisible: (s, g) => (name) => isVisible(name, g),
        packageSuggested: (state) => (name) =>
            !!Object.values(state.local || {})
                .concat(Object.values(state.add || {}))
                .find(
                    (pkg) =>
                        pkg.type &&
                        (pkg.type.substr(0, 7) === 'contao-' || pkg.name.substr(0, 7) === 'contao/') &&
                        pkg.suggest &&
                        Object.prototype.hasOwnProperty.call(pkg.suggest, name),
                ),

        totalChanges: (state) =>
            Object.keys(state.add).filter(isCountable).length +
            Object.keys(state.required).filter(isCountable).length +
            Object.keys(state.change).filter(isCountable).length +
            state.update.length +
            state.remove.length -
            Object.values(state.add).filter((p) => Object.keys(state.required).includes(p.name)).length -
            Object.values(state.change).filter((p) => Object.keys(state.required).includes(p.name)).length -
            state.remove.filter((p) => Object.keys(state.required).includes(p)).length,

        totalRequired: (state) =>
            Object.keys(state.required).length -
            Object.values(state.add).filter((pkg) => Object.keys(state.required).includes(pkg.name)).length -
            Object.values(state.change).filter((pkg) => Object.keys(state.required).includes(pkg.name)).length -
            state.remove.filter((pkg) => Object.keys(state.required).includes(pkg)).length,

        packageIncompatible: (state, get) => !!Object.values(state.add).find((p) => !p.constraint && !get.contaoSupported(p.contaoConstraint) && !get.packageFeature(p.name)),

        canResetChanges: (s, get) => get.totalChanges > get.totalRequired,

        visibleRequired: (s, g) => Object.values(s.required).filter((pkg) => isVisible(pkg.name, g)),
        visibleInstalled: (s, g) => Object.values(g.installed).filter((pkg) => isVisible(pkg.name, g)),
        visibleAdded: (s, g) => Object.values(s.add).filter((pkg) => isVisible(pkg.name, g)),

        installed: (state) => {
            if (!state.root || !state.installed) {
                return {};
            }

            const packages = {};

            Object.keys(state.root.require).forEach((require) => {
                if (!require.includes('/')) {
                    return;
                }

                if (state.installed[require]) {
                    packages[require] = {
                        name: require,
                        version: false,
                        constraint: state.root.require[require],
                    };

                    packages[require] = Object.assign(packages[require], state.installed[require]);
                }
            });

            return packages;
        },

        packageConstraint: (s, g) => (name) =>
            g.packageConstraintAdded(name) || g.packageConstraintChanged(name) || g.packageConstraintInstalled(name) || g.packageConstraintRequired(name),
        packageConstraintAdded: (s, g) => (name) => (g.packageAdded(name) ? s.add[name].constraint : null),
        packageConstraintChanged: (s, g) => (name) => (g.packageChanged(name) ? s.change[name] : null),
        packageConstraintInstalled: (s, g) => (name) => (g.packageInstalled(name) && g.packageRoot(name) ? g.installed[name].constraint : null),
        packageConstraintRequired: (s, g) => (name) => {
            if (g.packageRequired(name)) {
                return null;
            }

            return g.packageChanged(name) ? g.constraintChanged(name) : s.required[name]?.constraint;
        },
        contaoConstraint: (s, g) => (g.packageConstraint('contao/manager-bundle') ? composerRange(g.packageConstraint('contao/manager-bundle'), { includePrerelease: true }) : ''),
        contaoSupported: (s, g) => (constraint) =>
            !g.contaoConstraint ||
            !constraint ||
            intersects(composerRange(constraint, { includePrerelease: true, loose: true }), g.contaoConstraint, { includePrerelease: true, loose: true }),
    },

    mutations: {
        setInstalled(state, { root, local: packages, missing }) {
            const installed = {};
            const required = {};

            if (packages) {
                Object.keys(packages).forEach((name) => {
                    if (packages[name].version === false) {
                        required[name] = packages[name];
                    } else {
                        installed[name] = packages[name];
                    }
                });
            }

            if (root) {
                Object.keys(root.require).forEach((name) => {
                    if (!name.includes('/')) {
                        return;
                    }

                    if (!Object.prototype.hasOwnProperty.call(installed, name) && !Object.prototype.hasOwnProperty.call(required, name)) {
                        required[name] = { name, constraint: root.require[name] };
                    }
                });
            }

            if (missing) {
                missing.forEach((name) => {
                    required[name] = { name, constraint: null };
                });
            }

            state.root = root;
            state.local = packages;
            state.installed = installed;
            state.required = required;
        },

        clearInstalled(state) {
            state.root = null;
            state.local = null;
            state.installed = null;
            state.required = {};
        },

        add(state, pkg) {
            state.add[pkg.name] = pkg;
        },

        change(state, { name, version }) {
            this.commit('packages/restore', name);
            state.change[name] = version;
        },

        update(state, name) {
            this.commit('packages/restore', name);
            state.update.push(name);
        },

        remove(state, name) {
            this.commit('packages/restore', name);
            state.remove.push(name);
        },

        restore(state, name) {
            delete state.add[name];
            delete state.change[name];

            if (state.remove.includes(name)) {
                state.remove.splice(state.remove.indexOf(name), 1);
            }

            if (state.update.includes(name)) {
                state.update.splice(state.update.indexOf(name), 1);
            }
        },

        reset(state) {
            state.add = {};
            state.change = {};
            state.update = [];
            state.remove = [];
        },
    },

    actions: {
        async metadata({ state, dispatch }, data) {
            const name = data.name;

            if (data && !data.source && data.extra && data.extra['contao-metadata-url']) {
                return data;
            }

            const metadata = await dispatch('search/getPackage', name, { root: true });

            if (!metadata) {
                return data;
            }

            const getVersion = (packageData) => {
                if (packageData.version && valid(packageData.version)) {
                    return parse(packageData.version);
                }

                if (packageData.version_normalized) {
                    return coerce(packageData.version_normalized, { loose: true });
                }

                return null;
            };

            const rootConstraint = state.change[name] || state.root?.require[name];
            const rootVersion = state.installed ? getVersion(data) : null;

            metadata.update = null;
            if (
                metadata.versions &&
                rootConstraint &&
                rootConstraint.substr(0, 4) !== 'dev-' &&
                rootConstraint.substr(-4) !== '-dev' &&
                rootVersion &&
                metadata.versions.find((pkg) => getVersion(pkg)?.version === rootVersion.version)
            ) {
                const update = metadata.versions.filter((pkg) => getVersion(pkg)?.version === rootVersion.version || satisfies(getVersion(pkg), rootConstraint)).pop();

                if (!update) {
                    metadata.update = { valid: false, latest: true, version: null, time: null };
                } else {
                    metadata.update = { valid: true, latest: eq(getVersion(update), rootVersion), version: update.version, time: update.time };

                    if (metadata.latest && metadata.latest.version) {
                        metadata.latest.active = eq(getVersion(update), metadata.latest.version);
                    }
                }
            }

            let features = metadata?.features ? Object.keys(metadata.features) : [];

            if (rootVersion) {
                features = features.filter((f) => satisfies(rootVersion, metadata.features[f]));
            }

            const result = Object.assign({}, metadata, {
                dependents: data.dependents || metadata.dependents,
                conflict: data.conflict || metadata.conflict,
                require: data.require || metadata.require,
                'require-dev': data['require-dev'] || metadata['require-dev'],
                suggest: metadata.suggest,
                features: features,
            });

            if (data.suggest) {
                result.suggest = {};
                Object.keys(data.suggest).forEach((k) => {
                    result.suggest[k] = (metadata.suggest && metadata.suggest[k]) || data.suggest[k];
                });
            }

            return result;
        },

        async load({ state, commit, getters }, reset = true) {
            commit('clearInstalled');
            commit('search/reset', null, { root: true });

            if (reset) {
                commit('reset');
            }

            const load = [axios.get('api/packages/root'), axios.get('api/packages/local'), axios.get('api/packages/missing')];

            commit('setInstalled', {
                root: (await load[0]).data,
                local: (await load[1]).data,
                missing: (await load[2]).data,
            });

            if (!reset) {
                Object.keys(state.add).forEach((name) => {
                    if (getters.packageInstalled(name)) {
                        commit('restore', name);
                        commit('update', name);
                    }
                });

                Object.keys(state.change).forEach((name) => {
                    if (getters.versionInstalled(name, state.change[name])) {
                        commit('restore', name);
                        commit('update', name);
                    }
                });

                state.remove.forEach((name) => {
                    if (!getters.packageInstalled(name)) {
                        commit('restore', name);
                    }
                });
            }
        },

        apply({ state, dispatch }, options = { dry_run: false, update_all: false }) {
            const require = Object.assign({}, state.change);
            const remove = Array.from(state.remove);
            const update = Array.from(state.update).concat(
                Object.keys(state.required),
                Object.keys(state.change).filter((pkg) => !Object.keys(state.required).includes(pkg)),
                Array.from(state.remove).filter((pkg) => !Object.keys(state.required).includes(pkg)),
            );

            Object.keys(state.add).forEach((pkg) => {
                require[state.add[pkg].name] = state.add[pkg].constraint || null;
                update.push(state.add[pkg].name);
            });

            Object.keys(features).forEach((pkg) => {
                Object.keys(features[pkg]).forEach((feature) => {
                    if ((state.root && Object.keys(state.root.require).includes(feature)) || (state.installed && Object.keys(state.installed).includes(feature))) {
                        if (update.includes(pkg)) {
                            update.push(feature);
                        }

                        if (require[pkg]) {
                            require[feature] = require[pkg];
                        } else if (remove.includes(pkg)) {
                            remove.push(feature);
                        }

                        return;
                    }

                    if (!Object.prototype.hasOwnProperty.call(require, feature)) {
                        return;
                    }

                    if (!update.includes(feature)) {
                        update.push(feature);
                    }

                    // Feature was added, make sure it's the same version as the parent
                    if (!Object.prototype.hasOwnProperty.call(require, pkg) && state.root?.require[pkg]) {
                        require[feature] = state.root.require[pkg];
                    } else if (Object.prototype.hasOwnProperty.call(require, pkg)) {
                        require[feature] = require[pkg];
                    }
                });
            });

            const config = {
                require,
                remove,
                uploads: true,
                dry_run: !!options.dry_run,
            };

            if (!options.update_all) {
                config.update = update;
            }

            const task = {
                name: 'composer/update',
                config,
            };

            return dispatch('tasks/execute', task, { root: true });
        },

        updateAll({ state, getters, commit }) {
            Object.keys(state.root.require).forEach((name) => {
                if (!isVisible(name, getters)) {
                    return;
                }

                commit('update', name);
            });
        },
    },
};
