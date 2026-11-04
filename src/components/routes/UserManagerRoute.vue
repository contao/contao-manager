<template>
    <main-layout class="user-manager">
        <loading-spinner class="user-manager__loading" v-if="users === null">
            <p>{{ $t('ui.user-manager.loading') }}</p>
        </loading-spinner>

        <div v-else>
            <h2 class="user-manager__title" v-if="isGranted(scopes.ADMIN) && others.length">{{ $t('ui.user-manager.you') }}</h2>
            <div class="user-manager__list">
                <user-profile :user="you" @reload="load" />
                <template v-if="tokens[you.username]">
                    <user-token :token="token" v-for="token in tokens[you.username]" :key="token.id" @reload="load" />
                </template>
            </div>

            <template v-if="isGranted(scopes.ADMIN)">
                <h2 class="user-manager__title">{{ $t('ui.user-manager.others') }}</h2>
                <div class="user-manager__list">
                    <user-profile :user="user" :tokens="tokens[user.username]" @reload="load" v-for="user in others" :key="user.username" />
                    <div class="user-manager__item user-manager__item--new">
                        <button class="widget-button widget-button--inline widget-button--add" @click="addUser">{{ $t('ui.user-manager.invite') }}</button>
                    </div>
                </div>
            </template>
        </div>
    </main-layout>
</template>

<script>
import { mapState, mapGetters } from 'vuex';
import scopes from '../../scopes';
import MainLayout from '../layouts/MainLayout';
import LoadingSpinner from 'contao-package-list/src/components/fragments/LoadingSpinner';
import UserProfile from '@/components/routes/Users/UserProfile.vue';
import UserToken from '@/components/routes/Users/UserToken.vue';
import InviteUser from './Users/InviteUser';

export default {
    components: { MainLayout, LoadingSpinner, UserProfile, UserToken },

    data: () => ({
        users: null,
        tokens: [],
    }),

    computed: {
        ...mapState('auth', { currentUser: 'username', hasTotp: 'totpEnabled', hasPasskey: 'passkey' }),
        ...mapGetters('auth', ['isGranted']),
        scopes: () => scopes,

        you: (vm) => vm.users.find((u) => u.username === vm.currentUser),
        others: (vm) => vm.users.filter((u) => u.username !== vm.currentUser),
    },

    methods: {
        async load() {
            this.users = null;
            this.tokens = [];

            await this.$request.get('api/users', null, {
                200: (response) => {
                    this.tokens = {};

                    response.data.forEach((user) => {
                        this.$request.get(`api/users/${user.username}/tokens`, null, {
                            200: (response) => {
                                this.tokens[user.username] = Object.values(response.data);
                            },
                        });
                    });

                    this.users = response.data;
                },
            });
        },

        addUser() {
            this.$store.commit('modals/open', { id: 'invite-user', component: InviteUser });
        },
    },

    mounted() {
        this.load();
    },
};
</script>

<style rel="stylesheet/scss" lang="scss">
@use '~contao-package-list/src/assets/styles/defaults';

.user-manager {
    &__loading {
        margin: 100px 0;
        text-align: center;
        font-size: 20px;
        line-height: 1.5em;

        .sk-circle {
            width: 100px;
            height: 100px;
            margin: 0 auto 40px;
        }
    }

    &__list {
        display: grid;
        grid-template: 1fr / 1fr;
        gap: 20px;

        @include defaults.screen(600) {
            grid-template: 1fr / repeat(2, 1fr);
        }

        @include defaults.screen(800) {
            grid-template: 1fr / repeat(3, 1fr);
        }

        @include defaults.screen(1200) {
            grid-template: 1fr / repeat(4, 1fr);
        }
    }

    &__title {
        font-size: 18px;
        font-weight: 300;
        margin: 30px 0 10px;
    }

    &__item {
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        min-height: 300px;
        padding: 16px;
        background: var(--tiles-bg);
        border: 1px solid var(--tiles-bdr);
        border-radius: 14px;

        &--new {
            justify-content: center;
            align-items: center;
            background: none;
            border: 3px dashed var(--tiles-bdr);
        }
    }

    &__ribbon {
        position: absolute;
        top: 18px;
        right: -22px;
        width: 100px;
        font-size: 12px;
        color: #fff;
        font-weight: defaults.$font-weight-bold;
        line-height: 1.5;
        text-align: center;
        background: var(--btn-info);
        transform-origin: center center;
        transform: rotateZ(45deg);

        &--hint {
            cursor: help;
        }

        &--primary {
            background: var(--btn-primary);
        }

        &--warning {
            background: var(--btn-warning);
        }

        &--alert {
            background: var(--btn-alert);
        }
    }

    &__tokens {
        margin-top: 10px;
    }

    &__token {
        margin: 2px 0;
        display: flex;
        align-items: center;
        gap: 10px;

        > :first-child {
            flex-grow: 1;
            word-break: break-all;
        }

        .widget-button {
            margin-top: 0 !important;
            flex-shrink: 0;
        }
    }

    &__spacer {
        flex-grow: 1;
        min-height: 1em;
    }

    &__username {
        font-size: 18px;
        font-weight: defaults.$font-weight-bold;
    }

    &__scope {
        margin-top: 1em;
    }

    .widget-button {
        margin-top: 5px;
    }
}
</style>
